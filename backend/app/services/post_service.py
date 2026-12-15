from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple, Union
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from backend.app.core.exceptions import ForbiddenException, NotFoundException
from backend.app.core.pagination import decode_feed_cursor, encode_feed_cursor
from backend.app.core.utils import format_relative_time
from backend.app.models.post import (
    Post,
    PostScope,
    PostSourceType,
    PostStatus,
    PostType,
    PostVisibility,
)
from backend.app.models.reaction import Reaction
from backend.app.models.saved_post import SavedPost
from backend.app.models.user import User, UserRole
from backend.app.schemas.common import (
    CursorPaginatedResponse,
    PaginatedResponse,
    PaginationParams,
)
from backend.app.schemas.post import (
    FeedFilterParams,
    PostAuthorSummary,
    PostCommunityRef,
    PostCreate,
    PostMediaSchema,
    PostResponse,
    PostUpdate,
)
from backend.app.services.visibility_resolver import visibility_resolver


class PostService:
    async def create_post(
        self,
        db: AsyncSession,
        source_type: Union[str, PostSourceType] = PostSourceType.GLOBAL,
        source_id: Optional[str] = None,
        author: Optional[User] = None,
        payload: Optional[Union[PostCreate, Dict[str, Any]]] = None,
        *,
        system: bool = False,
    ) -> Post:
        """Create a canonical post.

        Signature per docs/contracts/canonical-post-integration.md:
        create_post(source_type, source_id, author, payload, *, system=False)
        Also backwards-compatible if called as create_post(db, author, post_in).
        """
        # Handle backwards-compatible argument calling
        if isinstance(source_type, AsyncSession):
            # Signature was: create_post(db, author, post_in)
            actual_db = source_type
            actual_author = source_id  # 2nd positional was author
            post_in = author  # 3rd positional was post_in
            actual_source_type = post_in.source_type if hasattr(post_in, "source_type") else PostSourceType.GLOBAL
            actual_source_id = post_in.source_id if hasattr(post_in, "source_id") else None
            system = False
        else:
            actual_db = db
            actual_source_type = source_type
            actual_source_id = source_id
            actual_author = author
            post_in = payload

        if isinstance(post_in, dict):
            post_in = PostCreate(**post_in)
        elif post_in is None:
            raise ValueError("Post payload is required")

        # Resolve body from either body or content
        body_text = post_in.get_body()

        media_dict = post_in.media.model_dump() if post_in.media else {}
        media_attachments = post_in.media_attachments or []

        author_id = None
        if not system and actual_author:
            author_id = actual_author.id

        # Normalize source_type
        if isinstance(actual_source_type, str):
            actual_source_type = PostSourceType(actual_source_type)

        # Idempotent creation for government_notice by (source_type, source_id)
        if actual_source_type == PostSourceType.GOVERNMENT_NOTICE and actual_source_id:
            existing_res = await actual_db.execute(
                select(Post).where(
                    Post.source_type == PostSourceType.GOVERNMENT_NOTICE,
                    Post.source_id == actual_source_id,
                    Post.is_deleted == False,
                )
            )
            existing_post = existing_res.scalar_one_or_none()
            if existing_post:
                return existing_post

        # Infer community_id if source_type is community
        community_id = post_in.community_id
        if actual_source_type == PostSourceType.COMMUNITY and actual_source_id:
            community_id = actual_source_id

        # Infer location if author present
        loc_label = post_in.location_label
        ward_num = post_in.ward_number
        muni = post_in.municipality
        if actual_author:
            if not loc_label and actual_author.ward_number:
                loc_label = f"{actual_author.municipality} Ward {actual_author.ward_number}"
            if ward_num is None:
                ward_num = actual_author.ward_number
            if muni is None:
                muni = actual_author.municipality

        db_post = Post(
            author_id=author_id,
            type=post_in.type,
            body=body_text,
            language=post_in.language,
            source_type=actual_source_type,
            source_id=actual_source_id,
            community_id=community_id,
            visibility=post_in.visibility,
            scope=post_in.scope,
            status=post_in.status,
            media_attachments=media_attachments,
            location_label=loc_label,
            ward_number=ward_num,
            municipality=muni,
            media_type=media_dict.get("type"),
            media_url=media_dict.get("url"),
            media_alt=media_dict.get("alt"),
            media_variant=media_dict.get("variant"),
            media_category_label=media_dict.get("category_label") or media_dict.get("categoryLabel"),
            media_headline=media_dict.get("headline"),
            media_summary=media_dict.get("summary"),
        )
        actual_db.add(db_post)
        await actual_db.commit()
        await actual_db.refresh(db_post)
        return db_post

    async def get_by_id(self, db: AsyncSession, post_id: str, include_deleted: bool = False) -> Post:
        stmt = (
            select(Post)
            .options(selectinload(Post.author))
            .where(Post.id == post_id)
        )
        if not include_deleted:
            stmt = stmt.where(Post.is_deleted == False)

        result = await db.execute(stmt)
        post = result.scalar_one_or_none()
        if not post:
            raise NotFoundException("Post not found")
        return post

    async def get_post(
        self, db: AsyncSession, post_id: str, viewer: Optional[User] = None
    ) -> PostResponse:
        post = await self.get_by_id(db, post_id)

        if post.status == PostStatus.REMOVED:
            raise NotFoundException("Post not found")
        if post.status == PostStatus.DRAFT:
            is_author = viewer is not None and post.author_id == viewer.id
            is_admin = viewer is not None and viewer.role in (
                UserRole.SUPER_ADMIN,
                UserRole.MUNICIPALITY_ADMIN,
            )
            if not (is_author or is_admin):
                raise ForbiddenException("You do not have permission to view this draft post")

        # Check visibility resolver
        can_see = await visibility_resolver.can_view(
            db=db,
            source_type=post.source_type.value if hasattr(post.source_type, "value") else str(post.source_type),
            source_id=post.source_id,
            viewer=viewer,
            post=post,
        )
        if not can_see:
            raise ForbiddenException("You do not have permission to view this post")

        return await self.format_post(db, post, viewer)

    async def format_posts_batch(
        self, db: AsyncSession, posts: List[Post], current_user: Optional[User] = None
    ) -> List[PostResponse]:
        """Format a list of posts without N+1 queries for reactions or saved state."""
        if not posts:
            return []

        post_ids = [p.id for p in posts]
        liked_post_ids: set[str] = set()
        saved_post_ids: set[str] = set()

        if current_user:
            like_res = await db.execute(
                select(Reaction.post_id).where(
                    Reaction.post_id.in_(post_ids),
                    Reaction.user_id == current_user.id,
                )
            )
            liked_post_ids = {pid for pid in like_res.scalars().all() if pid}

            saved_res = await db.execute(
                select(SavedPost.post_id).where(
                    SavedPost.post_id.in_(post_ids),
                    SavedPost.user_id == current_user.id,
                )
            )
            saved_post_ids = {pid for pid in saved_res.scalars().all() if pid}

        results: List[PostResponse] = []
        for post in posts:
            results.append(
                await self._build_post_response(
                    db,
                    post,
                    is_liked=post.id in liked_post_ids,
                    is_saved=post.id in saved_post_ids,
                )
            )
        return results

    async def _build_post_response(
        self,
        db: AsyncSession,
        post: Post,
        *,
        is_liked: bool,
        is_saved: bool,
    ) -> PostResponse:
        author_summary = None
        if post.author:
            author_summary = PostAuthorSummary(
                id=post.author.id,
                name=post.author.full_name,
                avatarUrl=post.author.avatar_url,
                profileTo=f"/profile/{post.author.id}",
            )
        elif post.author_id:
            author_res = await db.execute(select(User).where(User.id == post.author_id))
            author = author_res.scalar_one_or_none()
            if author:
                author_summary = PostAuthorSummary(
                    id=author.id,
                    name=author.full_name,
                    avatarUrl=author.avatar_url,
                    profileTo=f"/profile/{author.id}",
                )
        else:
            # System or official post
            author_summary = PostAuthorSummary(
                id=None,
                name="WardWise Official / Notice",
                avatarUrl=None,
                profileTo=None,
            )

        media = None
        if post.media_url:
            media = PostMediaSchema(
                type=post.media_type or "image",
                url=post.media_url,
                alt=post.media_alt,
                variant=post.media_variant,
                categoryLabel=post.media_category_label,
                headline=post.media_headline,
                summary=post.media_summary,
            )

        community = None
        comm_id = post.community_id or (post.source_id if post.source_type == PostSourceType.COMMUNITY else None)
        if comm_id:
            community = PostCommunityRef(
                id=comm_id,
                name=f"Community {comm_id[:8]}",
                to=f"/communities/{comm_id}",
            )

        return PostResponse(
            id=post.id,
            author=author_summary,
            community=community,
            content=post.body,
            body=post.body,
            type=post.type,
            language=post.language,
            sourceType=post.source_type.value if hasattr(post.source_type, "value") else str(post.source_type),
            sourceId=post.source_id,
            visibility=post.visibility,
            scope=post.scope,
            status=post.status,
            isDeleted=post.is_deleted,
            moderationFlags=post.moderation_flags or {},
            mediaAttachments=post.media_attachments or [],
            locationLabel=post.location_label,
            wardNumber=post.ward_number,
            municipality=post.municipality,
            media=media,
            likeCount=post.like_count,
            commentCount=post.comment_count,
            shareCount=post.share_count,
            isLiked=is_liked,
            isSaved=is_saved,
            geminiSummary=post.gemini_summary,
            createdAt=post.created_at,
            createdAtLabel=format_relative_time(post.created_at),
            updatedAt=post.updated_at,
        )

    async def format_post(
        self, db: AsyncSession, post: Post, current_user: Optional[User] = None
    ) -> PostResponse:
        items = await self.format_posts_batch(db, [post], current_user=current_user)
        return items[0]

    async def update_post(
        self, db: AsyncSession, post_id: str, user: User, post_in: PostUpdate
    ) -> Post:
        post = await self.get_by_id(db, post_id)
        if post.author_id != user.id and user.role not in [
            UserRole.SUPER_ADMIN,
            UserRole.MUNICIPALITY_ADMIN,
        ]:
            raise ForbiddenException("You cannot edit this post")

        body_update = post_in.body or post_in.content
        if body_update is not None:
            post.body = body_update
        if post_in.type is not None:
            post.type = post_in.type
        if post_in.language is not None:
            post.language = post_in.language
        if post_in.visibility is not None:
            post.visibility = post_in.visibility
        if post_in.scope is not None:
            post.scope = post_in.scope
        if post_in.status is not None:
            post.status = post_in.status
        if post_in.location_label is not None:
            post.location_label = post_in.location_label
        if post_in.ward_number is not None:
            post.ward_number = post_in.ward_number
        if post_in.municipality is not None:
            post.municipality = post_in.municipality
        if post_in.media is not None:
            post.media_type = post_in.media.type
            post.media_url = post_in.media.url
            post.media_alt = post_in.media.alt
            post.media_variant = post_in.media.variant
            post.media_category_label = post_in.media.categoryLabel or post_in.media.category_label
            post.media_headline = post_in.media.headline
            post.media_summary = post_in.media.summary
        if post_in.media_attachments is not None:
            post.media_attachments = post_in.media_attachments

        await db.commit()
        await db.refresh(post)
        return post

    async def delete_post(
        self, db: AsyncSession, post_id: str, user: User, *, is_moderator: bool = False
    ) -> None:
        """Soft delete post."""
        post = await self.get_by_id(db, post_id)
        if (
            not is_moderator
            and post.author_id != user.id
            and user.role not in [
                UserRole.SUPER_ADMIN,
                UserRole.MUNICIPALITY_ADMIN,
            ]
        ):
            raise ForbiddenException("You cannot delete this post")

        post.is_deleted = True
        post.deleted_at = datetime.now(timezone.utc)
        post.status = PostStatus.REMOVED
        await db.commit()

    async def restore_post(self, db: AsyncSession, post_id: str, user: User) -> Post:
        """Restore soft-deleted post."""
        post = await self.get_by_id(db, post_id, include_deleted=True)
        if post.author_id != user.id and user.role not in [
            UserRole.SUPER_ADMIN,
            UserRole.MUNICIPALITY_ADMIN,
        ]:
            raise ForbiddenException("You cannot restore this post")

        post.is_deleted = False
        post.deleted_at = None
        post.status = PostStatus.PUBLISHED
        await db.commit()
        await db.refresh(post)
        return post

    async def react(
        self, db: AsyncSession, post_id: str, user: User, reaction_type: str = "like"
    ) -> Tuple[bool, int]:
        """React to a post (delegates to canonical ReactionService)."""
        from backend.app.services.reaction_service import reaction_service

        return await reaction_service.toggle_post_like(
            db, post_id, user, reaction_type=reaction_type
        )

    async def save(self, db: AsyncSession, post_id: str, user: User) -> bool:
        """Toggle saved status of a post (delegates to canonical ReactionService)."""
        from backend.app.services.reaction_service import reaction_service

        return await reaction_service.toggle_save_post(db, post_id, user)

    async def report_post(
        self, db: AsyncSession, post_id: str, user: User, reason: str, details: Optional[str] = None
    ) -> Dict[str, Any]:
        """Reporting hook for moderation."""
        post = await self.get_by_id(db, post_id)

        flags = dict(post.moderation_flags or {})
        reports = flags.get("reports", [])
        reports.append({
            "reporter_user_id": user.id,
            "reason": reason,
            "details": details,
            "reported_at": datetime.now(timezone.utc).isoformat(),
        })
        flags["reports"] = reports
        flags["reported_count"] = len(reports)
        flags["review_required"] = True
        post.moderation_flags = flags

        await db.commit()
        await db.refresh(post)
        return {
            "post_id": post.id,
            "reported": True,
            "moderation_status": "under_review",
            "message": "Report submitted for moderation review",
        }

    async def list_global_feed(
        self,
        db: AsyncSession,
        cursor: Optional[str] = None,
        viewer: Optional[User] = None,
        limit: int = 20,
        filters: Optional[FeedFilterParams] = None,
    ) -> CursorPaginatedResponse[PostResponse]:
        """Fetch global feed using stable cursor pagination (created_at DESC, id DESC)."""
        query = (
            select(Post)
            .options(selectinload(Post.author))
            .where(Post.is_deleted == False)
            .where(Post.status == PostStatus.PUBLISHED)
        )

        # Apply feed filters if supplied
        if filters:
            if filters.scope == "national":
                query = query.where(Post.scope == PostScope.NATIONAL)
            elif filters.scope == "ward":
                target_ward = filters.ward_number or (viewer.ward_number if viewer else None)
                target_muni = filters.municipality or (viewer.municipality if viewer else None)
                if target_ward:
                    query = query.where(Post.ward_number == target_ward)
                if target_muni:
                    query = query.where(Post.municipality == target_muni)
            elif filters.scope == "community":
                if filters.community_id:
                    query = query.where(Post.community_id == filters.community_id)
                else:
                    query = query.where(Post.community_id.is_not(None))

            if filters.source_type:
                query = query.where(Post.source_type == filters.source_type)
            if filters.post_type:
                query = query.where(Post.type == filters.post_type)

            if filters.ward_number and filters.scope != "ward":
                query = query.where(Post.ward_number == filters.ward_number)
            if filters.municipality and filters.scope != "ward":
                query = query.where(Post.municipality == filters.municipality)
            if filters.community_id and filters.scope != "community":
                query = query.where(Post.community_id == filters.community_id)

            if filters.cursor and not cursor:
                cursor = filters.cursor

        # Fetch batches with advancing cursor until limit + 1 visible posts or DB exhausted
        batch_size = max(limit * 2, 20)
        visible_posts: List[Post] = []
        scan_cursor = cursor

        while len(visible_posts) < limit + 1:
            batch_query = query
            if scan_cursor:
                cursor_data = decode_feed_cursor(scan_cursor)
                if cursor_data:
                    cursor_dt, cursor_id = cursor_data
                    batch_query = batch_query.where(
                        or_(
                            Post.created_at < cursor_dt,
                            (Post.created_at == cursor_dt) & (Post.id < cursor_id),
                        )
                    )

            batch_query = batch_query.order_by(Post.created_at.desc(), Post.id.desc()).limit(batch_size)
            result = await db.execute(batch_query)
            candidates = result.scalars().all()
            if not candidates:
                break

            for p in candidates:
                stype = p.source_type.value if hasattr(p.source_type, "value") else str(p.source_type)
                can_see = await visibility_resolver.can_view(
                    db=db,
                    source_type=stype,
                    source_id=p.source_id,
                    viewer=viewer,
                    post=p,
                )
                if can_see:
                    visible_posts.append(p)
                    if len(visible_posts) == limit + 1:
                        break

            if len(candidates) < batch_size:
                break
            last_candidate = candidates[-1]
            scan_cursor = encode_feed_cursor(last_candidate.created_at, last_candidate.id)

        has_more = len(visible_posts) > limit
        page_items = visible_posts[:limit]

        next_cursor = None
        if has_more and page_items:
            last_item = page_items[-1]
            next_cursor = encode_feed_cursor(last_item.created_at, last_item.id)

        formatted_items = await self.format_posts_batch(db, page_items, current_user=viewer)

        return CursorPaginatedResponse[PostResponse](
            items=formatted_items,
            next_cursor=next_cursor,
            has_more=has_more,
            limit=limit,
        )

    async def list_posts_by_source(
        self,
        db: AsyncSession,
        source_type: str,
        source_id: str,
        cursor: Optional[str] = None,
        viewer: Optional[User] = None,
        limit: int = 20,
        params: Optional[PaginationParams] = None,
    ) -> CursorPaginatedResponse[PostResponse]:
        """Fetch posts by source. Resolves visibility before returning."""
        # Check source visibility
        can_see = await visibility_resolver.can_view(
            db=db,
            source_type=source_type,
            source_id=source_id,
            viewer=viewer,
        )
        if not can_see:
            raise ForbiddenException(f"Viewer not authorized for source {source_type}:{source_id}")

        query = (
            select(Post)
            .options(selectinload(Post.author))
            .where(Post.is_deleted == False)
            .where(Post.status == PostStatus.PUBLISHED)
        )

        if source_type == "community":
            query = query.where(or_(Post.community_id == source_id, (Post.source_type == PostSourceType.COMMUNITY) & (Post.source_id == source_id)))
        elif source_type in ("author", "user"):
            query = query.where(Post.author_id == source_id)
        elif source_type == "government_notice":
            query = query.where((Post.source_type == PostSourceType.GOVERNMENT_NOTICE) & (Post.source_id == source_id))
        elif source_type == "event":
            query = query.where((Post.source_type == PostSourceType.EVENT) & (Post.source_id == source_id))
        elif source_type == "ward":
            try:
                ward_num = int(source_id)
                query = query.where(Post.ward_number == ward_num)
            except ValueError:
                pass
        else:
            query = query.where(Post.source_type == source_type, Post.source_id == source_id)

        # Handle cursor
        if cursor:
            cursor_data = decode_feed_cursor(cursor)
            if cursor_data:
                cursor_dt, cursor_id = cursor_data
                query = query.where(
                    or_(
                        Post.created_at < cursor_dt,
                        (Post.created_at == cursor_dt) & (Post.id < cursor_id),
                    )
                )

        query = query.order_by(Post.created_at.desc(), Post.id.desc())
        result = await db.execute(query)
        posts = result.scalars().all()

        visible_posts: List[Post] = []
        for p in posts:
            stype = p.source_type.value if hasattr(p.source_type, "value") else str(p.source_type)
            if await visibility_resolver.can_view(db, stype, p.source_id, viewer, p):
                visible_posts.append(p)
                if len(visible_posts) == limit + 1:
                    break

        has_more = len(visible_posts) > limit
        page_items = visible_posts[:limit]

        next_cursor = None
        if has_more and page_items:
            last_item = page_items[-1]
            next_cursor = encode_feed_cursor(last_item.created_at, last_item.id)

        formatted_items = await self.format_posts_batch(db, page_items, current_user=viewer)

        return CursorPaginatedResponse[PostResponse](
            items=formatted_items,
            next_cursor=next_cursor,
            has_more=has_more,
            limit=limit,
        )

    async def attach_media(
        self, db: AsyncSession, post_id: str, media_data: dict, current_user: User
    ) -> PostResponse:
        post = await self.get_by_id(db, post_id)
        if post.author_id != current_user.id and current_user.role not in [
            UserRole.SUPER_ADMIN,
            UserRole.MUNICIPALITY_ADMIN,
        ]:
            raise ForbiddenException("You cannot attach media to this post")

        post.media_type = media_data.get("type", "image")
        post.media_url = media_data.get("url")
        post.media_alt = media_data.get("alt")
        post.media_variant = media_data.get("variant")
        post.media_category_label = media_data.get("category_label") or media_data.get("categoryLabel")
        post.media_headline = media_data.get("headline")
        post.media_summary = media_data.get("summary")

        # Also append to media_attachments list
        attachments = list(post.media_attachments or [])
        attachments.append(media_data)
        post.media_attachments = attachments

        await db.commit()
        await db.refresh(post)
        return await self.format_post(db, post, current_user)

    async def withdraw_post_by_source(
        self,
        db: AsyncSession,
        source_type: str,
        source_id: str,
    ) -> int:
        """Unpublish/withdraw posts for a source without deleting audit history."""
        st = PostSourceType(source_type) if isinstance(source_type, str) else source_type
        res = await db.execute(
            select(Post).where(
                Post.source_type == st,
                Post.source_id == source_id,
                Post.is_deleted == False,
            )
        )
        count = 0
        for post in res.scalars().all():
            post.status = PostStatus.REMOVED
            count += 1
        await db.flush()
        return count


post_service = PostService()
