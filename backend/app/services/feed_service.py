from typing import List, Optional, Tuple
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.app.models.post import Post, PostScope, PostStatus
from backend.app.models.user import User
from backend.app.schemas.post import FeedFilterParams, PostResponse
from backend.app.services.post_service import post_service
from backend.app.services.visibility_resolver import visibility_resolver


class FeedService:
    async def get_feed(
        self,
        db: AsyncSession,
        current_user: Optional[User],
        filters: FeedFilterParams,
    ) -> Tuple[List[PostResponse], int]:
        query = (
            select(Post)
            .options(selectinload(Post.author))
            .where(Post.is_deleted == False, Post.status == PostStatus.PUBLISHED)
        )

        if filters.scope == "national":
            query = query.where(Post.scope == PostScope.NATIONAL)
        elif filters.scope == "ward":
            target_ward = filters.ward_number or (current_user.ward_number if current_user else None)
            target_muni = filters.municipality or (current_user.municipality if current_user else None)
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

        query = query.order_by(Post.created_at.desc(), Post.id.desc())
        res = await db.execute(query)
        candidates = res.scalars().all()

        visible_posts: List[Post] = []
        for p in candidates:
            stype = p.source_type.value if hasattr(p.source_type, "value") else str(p.source_type)
            if await visibility_resolver.can_view(db, stype, p.source_id, current_user, p):
                visible_posts.append(p)

        total = len(visible_posts)
        start = (filters.page - 1) * filters.page_size
        page_items = visible_posts[start : start + filters.page_size]
        formatted_items = await post_service.format_posts_batch(db, page_items, current_user=current_user)
        return formatted_items, total


feed_service = FeedService()
