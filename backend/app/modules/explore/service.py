"""Explore domain service for aggregated, deterministic civic discovery."""

from datetime import datetime, timezone
from typing import Any, List, Optional
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.app.core.utils import format_relative_time
import backend.app.models.registry  # noqa: F401
from backend.app.models.post import Post, PostSourceType, PostStatus
from backend.app.modules.communities.models import Community, CommunityVisibility
from backend.app.modules.communities.schemas import CommunityResponse
from backend.app.modules.events.models import Event, EventStatus, EventVisibility
from backend.app.modules.events.schemas import EventResponse
from backend.app.modules.explore.schemas import ExploreResponse
from backend.app.schemas.post import PostAuthorSummary, PostResponse


class ExploreService:
    """Aggregated discovery service with deterministic ranking."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_explore(
        self,
        viewer: Optional[Any] = None,
        ward_number: Optional[int] = None,
        limit: int = 5,
    ) -> ExploreResponse:
        """Return deterministic discovery sections:
        1. Trending communities: public communities ranked by member_count DESC, created_at DESC, id ASC.
        2. Upcoming events: published public events with ends_at >= now, ranked by going_count DESC, starts_at ASC, id ASC.
        3. Suggested communities: public communities prioritizing viewer's ward_number, then member_count DESC, id ASC.
        4. Government notices: published posts with source_type='government_notice', ranked by created_at DESC, id ASC.
        """
        effective_ward = ward_number
        if effective_ward is None and viewer is not None:
            effective_ward = getattr(viewer, "ward_number", None)

        # 1. Trending Communities
        trending_stmt = (
            select(Community)
            .where(Community.visibility == CommunityVisibility.PUBLIC)
            .order_by(desc(Community.member_count), desc(Community.created_at), Community.id.asc())
            .limit(limit)
        )
        trending_res = await self.db.execute(trending_stmt)
        trending_communities = [
            CommunityResponse.model_validate(c) for c in trending_res.scalars().all()
        ]

        # 2. Upcoming Events
        now = datetime.now(timezone.utc)
        events_stmt = (
            select(Event)
            .where(
                Event.status == EventStatus.PUBLISHED,
                Event.visibility == EventVisibility.PUBLIC,
                Event.ends_at >= now,
            )
            .order_by(desc(Event.going_count), Event.starts_at.asc(), Event.id.asc())
            .limit(limit)
        )
        events_res = await self.db.execute(events_stmt)
        upcoming_events = [
            EventResponse.model_validate(e) for e in events_res.scalars().all()
        ]

        # 3. Suggested Communities (ward-matched first, then fallback to public)
        suggested_communities: List[CommunityResponse] = []
        if effective_ward is not None:
            ward_stmt = (
                select(Community)
                .where(
                    Community.visibility == CommunityVisibility.PUBLIC,
                    Community.ward_number == effective_ward,
                )
                .order_by(desc(Community.member_count), Community.id.asc())
                .limit(limit)
            )
            ward_res = await self.db.execute(ward_stmt)
            suggested_communities = [
                CommunityResponse.model_validate(c) for c in ward_res.scalars().all()
            ]

        if len(suggested_communities) < limit:
            existing_ids = {c.id for c in suggested_communities}
            remaining = limit - len(suggested_communities)
            fallback_stmt = (
                select(Community)
                .where(Community.visibility == CommunityVisibility.PUBLIC)
                .order_by(desc(Community.member_count), Community.id.asc())
                .limit(limit + len(existing_ids))
            )
            fallback_res = await self.db.execute(fallback_stmt)
            for c in fallback_res.scalars().all():
                if c.id not in existing_ids:
                    suggested_communities.append(CommunityResponse.model_validate(c))
                    existing_ids.add(c.id)
                    if len(suggested_communities) >= limit:
                        break

        # 4. Government Notices (via canonical Post source_type='government_notice')
        notices_stmt = (
            select(Post)
            .options(selectinload(Post.author))
            .where(
                Post.source_type == PostSourceType.GOVERNMENT_NOTICE,
                Post.status == PostStatus.PUBLISHED,
                Post.is_deleted == False,
            )
            .order_by(desc(Post.created_at), Post.id.asc())
            .limit(limit)
        )
        notices_res = await self.db.execute(notices_stmt)
        government_notices: List[PostResponse] = []
        for p in notices_res.scalars().all():
            author_summary = PostAuthorSummary(
                id=p.author.id if p.author else None,
                name=p.author.full_name if p.author else "WardWise Official / Notice",
                avatarUrl=p.author.avatar_url if p.author else None,
                profileTo=f"/users/{p.author.username}" if p.author else None,
            )
            government_notices.append(
                PostResponse(
                    id=p.id,
                    author=author_summary,
                    content=p.body,
                    body=p.body,
                    type=p.type,
                    language=p.language,
                    sourceType=p.source_type.value if hasattr(p.source_type, "value") else str(p.source_type),
                    sourceId=p.source_id,
                    visibility=p.visibility,
                    scope=p.scope,
                    status=p.status,
                    isDeleted=p.is_deleted,
                    moderationFlags=p.moderation_flags or {},
                    mediaAttachments=p.media_attachments or [],
                    locationLabel=p.location_label,
                    wardNumber=p.ward_number,
                    municipality=p.municipality,
                    createdAt=p.created_at,
                    createdAtLabel=format_relative_time(p.created_at),
                    updatedAt=p.updated_at,
                )
            )

        ranking_metadata = {
            "deterministic": True,
            "ward_filter": effective_ward,
            "rules": {
                "trending_communities": "member_count DESC, created_at DESC, id ASC",
                "upcoming_events": "going_count DESC, starts_at ASC, id ASC",
                "suggested_communities": "ward_match DESC, member_count DESC, id ASC",
                "government_notices": "created_at DESC, id ASC",
            },
        }

        return ExploreResponse(
            trending_communities=trending_communities,
            upcoming_events=upcoming_events,
            suggested_communities=suggested_communities,
            government_notices=government_notices,
            ranking_metadata=ranking_metadata,
        )
