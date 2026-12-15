from typing import List, Tuple
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.app.core.exceptions import BadRequestException, ForbiddenException, NotFoundException
from backend.app.models.comment import Comment
from backend.app.models.post import Post, PostStatus
from backend.app.models.reaction import Reaction
from backend.app.models.saved_post import SavedPost
from backend.app.models.user import User
from backend.app.schemas.post import PostResponse
from backend.app.services.visibility_resolver import visibility_resolver

SUPPORTED_REACTION_TYPES = frozenset({"like", "love", "care", "support", "insightful"})


class ReactionService:
    @staticmethod
    def _validate_reaction_type(reaction_type: str) -> str:
        rtype = (reaction_type or "like").strip().lower()
        if rtype not in SUPPORTED_REACTION_TYPES:
            raise BadRequestException(
                f"Unsupported reaction type '{reaction_type}'. Allowed: {sorted(SUPPORTED_REACTION_TYPES)}"
            )
        return rtype

    @staticmethod
    async def _ensure_post_accessible(db: AsyncSession, post: Post, user: User) -> None:
        if post.is_deleted or post.status != PostStatus.PUBLISHED:
            raise NotFoundException("Post not found")
        stype = post.source_type.value if hasattr(post.source_type, "value") else str(post.source_type)
        if not await visibility_resolver.can_view(db, stype, post.source_id, user, post):
            raise ForbiddenException("You do not have permission to access this post")

    async def toggle_post_like(
        self, db: AsyncSession, post_id: str, user: User, reaction_type: str = "like"
    ) -> Tuple[bool, int]:
        rtype = self._validate_reaction_type(reaction_type)

        post_res = await db.execute(select(Post).where(Post.id == post_id, Post.is_deleted == False))
        post = post_res.scalar_one_or_none()
        if not post:
            raise NotFoundException("Post not found")
        await self._ensure_post_accessible(db, post, user)

        stmt = select(Reaction).where(
            Reaction.post_id == post_id,
            Reaction.comment_id.is_(None),
            Reaction.user_id == user.id,
            Reaction.reaction_type == rtype,
        )
        res = await db.execute(stmt)
        existing = res.scalar_one_or_none()

        if existing:
            await db.delete(existing)
            if rtype == "like" and post.like_count > 0:
                post.like_count -= 1
            is_active = False
            await db.commit()
        else:
            new_reaction = Reaction(
                post_id=post_id,
                comment_id=None,
                user_id=user.id,
                reaction_type=rtype,
            )
            db.add(new_reaction)
            if rtype == "like":
                post.like_count += 1
            try:
                await db.commit()
                is_active = True
                if post.author_id and post.author_id != user.id:
                    from backend.app.core.events import event_bus
                    await event_bus.emit(
                        "post.reaction",
                        {
                            "author_id": post.author_id,
                            "user_id": user.id,
                            "actor_name": user.full_name or user.username,
                            "post_id": post.id,
                            "reaction_type": rtype,
                        },
                    )
            except IntegrityError:
                await db.rollback()
                is_active = True

        await db.refresh(post)
        return is_active, post.like_count

    async def toggle_comment_reaction(
        self, db: AsyncSession, comment_id: str, user: User, reaction_type: str = "like"
    ) -> Tuple[bool, int]:
        rtype = self._validate_reaction_type(reaction_type)

        comment_res = await db.execute(
            select(Comment).where(Comment.id == comment_id, Comment.is_deleted == False)
        )
        comment = comment_res.scalar_one_or_none()
        if not comment:
            raise NotFoundException("Comment not found")

        post_res = await db.execute(select(Post).where(Post.id == comment.post_id))
        post = post_res.scalar_one_or_none()
        if not post:
            raise NotFoundException("Post not found")
        await self._ensure_post_accessible(db, post, user)

        stmt = select(Reaction).where(
            Reaction.comment_id == comment_id,
            Reaction.post_id.is_(None),
            Reaction.user_id == user.id,
            Reaction.reaction_type == rtype,
        )
        res = await db.execute(stmt)
        existing = res.scalar_one_or_none()

        if existing:
            await db.delete(existing)
            is_active = False
            await db.commit()
        else:
            db.add(
                Reaction(
                    post_id=None,
                    comment_id=comment_id,
                    user_id=user.id,
                    reaction_type=rtype,
                )
            )
            try:
                await db.commit()
                is_active = True
                if post.author_id and post.author_id != user.id:
                    from backend.app.core.events import event_bus
                    await event_bus.emit(
                        "post.reaction",
                        {
                            "author_id": post.author_id,
                            "user_id": user.id,
                            "actor_name": user.full_name or user.username,
                            "post_id": post.id,
                            "reaction_type": rtype,
                        },
                    )
            except IntegrityError:
                await db.rollback()
                is_active = True

        count_res = await db.execute(
            select(func.count(Reaction.id)).where(
                Reaction.comment_id == comment_id,
                Reaction.reaction_type == rtype,
            )
        )
        return is_active, int(count_res.scalar_one() or 0)

    async def toggle_save_post(self, db: AsyncSession, post_id: str, user: User) -> bool:
        post_res = await db.execute(select(Post).where(Post.id == post_id, Post.is_deleted == False))
        post = post_res.scalar_one_or_none()
        if not post:
            raise NotFoundException("Post not found")
        await self._ensure_post_accessible(db, post, user)

        stmt = select(SavedPost).where(SavedPost.post_id == post_id, SavedPost.user_id == user.id)
        res = await db.execute(stmt)
        existing = res.scalar_one_or_none()

        if existing:
            await db.delete(existing)
            is_saved = False
            await db.commit()
        else:
            db.add(SavedPost(post_id=post_id, user_id=user.id))
            try:
                await db.commit()
                is_saved = True
            except IntegrityError:
                await db.rollback()
                is_saved = True

        return is_saved

    async def get_saved_posts(
        self, db: AsyncSession, user: User, page: int = 1, page_size: int = 20
    ) -> Tuple[List[PostResponse], int]:
        from backend.app.services.post_service import post_service

        stmt = (
            select(Post)
            .join(SavedPost, SavedPost.post_id == Post.id)
            .options(selectinload(Post.author))
            .where(
                SavedPost.user_id == user.id,
                Post.is_deleted == False,
                Post.status == PostStatus.PUBLISHED,
            )
            .order_by(SavedPost.created_at.desc())
        )
        result = await db.execute(stmt)
        candidates = result.scalars().all()

        visible_posts: List[Post] = []
        for post in candidates:
            stype = post.source_type.value if hasattr(post.source_type, "value") else str(post.source_type)
            if await visibility_resolver.can_view(db, stype, post.source_id, user, post):
                visible_posts.append(post)

        total = len(visible_posts)
        start = (page - 1) * page_size
        page_items = visible_posts[start : start + page_size]
        formatted_items = await post_service.format_posts_batch(db, page_items, current_user=user)
        return formatted_items, total


reaction_service = ReactionService()
