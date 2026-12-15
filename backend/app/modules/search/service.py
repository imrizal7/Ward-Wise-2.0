"""Search domain service for cross-entity search and instant suggestions.

Design & Indexing Strategy:
- In production (Postgres), full-text search utilizes gin(to_tsvector('nepali_or_english', title || ' ' || description))
  and trigram index via `pg_trgm` extension on `(name gin_trgm_ops)`.
- In SQLite/portable fallback (and test environments), case-insensitive LIKE/substring matching
  is used to guarantee full functionality across environments.
- Integrates with Communities and Events now; PostService hook will be plugged in when available.
"""

from typing import Any, List, Optional
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.post import Post, PostStatus, PostVisibility
from backend.app.models.user import User
from backend.app.modules.communities.models import Community, CommunityVisibility
from backend.app.modules.communities.schemas import CommunityResponse
from backend.app.modules.communities.service import CommunityService
from backend.app.modules.events.models import Event, EventStatus, EventVisibility
from backend.app.modules.events.schemas import EventResponse
from backend.app.modules.events.service import EventService
from backend.app.modules.search.schemas import (
    SearchPostItem,
    SearchResponse,
    SearchResultItem,
    SearchUserItem,
    SuggestionItem,
)
from backend.app.services.visibility_resolver import visibility_resolver


def _escape_like(value: str) -> str:
    """Escape SQL LIKE wildcards (%, _, \\) to prevent wildcard injection."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class SearchService:
    """Unified search and suggestions service for communities, events, and posts."""

    def __init__(
        self,
        db: AsyncSession,
        community_service: Optional[CommunityService] = None,
        event_service: Optional[EventService] = None,
        post_service: Optional[Any] = None,
    ) -> None:
        self.db = db
        self.community_service = community_service or CommunityService(db)
        self.event_service = event_service or EventService(db)
        self.post_service = post_service

    async def search(
        self,
        query: str,
        viewer: Optional[Any] = None,
        ward_number: Optional[int] = None,
        entity_type: Optional[str] = None,
        limit: int = 10,
    ) -> SearchResponse:
        """Execute unified search across communities, events, users, and posts."""
        clean_q = query.strip()
        if len(clean_q) < 2:
            return SearchResponse(query=clean_q, total=0, communities=[], events=[], users=[], posts=[], items=[])

        escaped_q = _escape_like(clean_q.lower())
        pattern = f"%{escaped_q}%"

        visible_comms: List[CommunityResponse] = []
        events: List[EventResponse] = []
        users: List[SearchUserItem] = []
        posts: List[SearchPostItem] = []

        # 1. Search Communities (filtering by visibility)
        if entity_type in (None, "community"):
            comm_stmt = select(Community).where(
                or_(
                    func.lower(Community.name).like(pattern, escape="\\"),
                    func.lower(Community.description).like(pattern, escape="\\"),
                )
            )
            if ward_number is not None:
                comm_stmt = comm_stmt.where(Community.ward_number == ward_number)

            comm_res = await self.db.execute(comm_stmt.order_by(Community.member_count.desc()).limit(limit))
            all_comms = comm_res.scalars().all()

            for c in all_comms:
                if await self.community_service.can_view_community(c, viewer):
                    visible_comms.append(CommunityResponse.model_validate(c))

        # 2. Search Events (published events only)
        if entity_type in (None, "event"):
            event_stmt = select(Event).where(
                Event.status == EventStatus.PUBLISHED,
                Event.visibility == EventVisibility.PUBLIC,
                or_(
                    func.lower(Event.title).like(pattern, escape="\\"),
                    func.lower(Event.description).like(pattern, escape="\\"),
                    func.lower(Event.location).like(pattern, escape="\\"),
                ),
            )
            if ward_number is not None:
                event_stmt = event_stmt.where(Event.ward_number == ward_number)

            event_res = await self.db.execute(event_stmt.order_by(Event.starts_at.asc()).limit(limit))
            events = [EventResponse.model_validate(e) for e in event_res.scalars().all()]

        # 3. Search Users (active users only)
        if entity_type in (None, "user"):
            user_stmt = select(User).where(
                User.is_active == True,
                or_(
                    func.lower(User.username).like(pattern, escape="\\"),
                    func.lower(User.full_name).like(pattern, escape="\\"),
                ),
            )
            if ward_number is not None:
                user_stmt = user_stmt.where(User.ward_number == ward_number)

            user_res = await self.db.execute(user_stmt.order_by(User.full_name.asc()).limit(limit))
            for u in user_res.scalars().all():
                users.append(
                    SearchUserItem(
                        id=u.id,
                        username=u.username,
                        full_name=u.full_name,
                        avatar_url=u.avatar_url,
                        ward_number=u.ward_number,
                    )
                )

        # 4. Search Posts (published, non-deleted, visibility-enforced)
        if entity_type in (None, "post"):
            post_stmt = select(Post).where(
                Post.status == PostStatus.PUBLISHED,
                Post.is_deleted == False,
                func.lower(Post.body).like(pattern, escape="\\"),
            )
            if ward_number is not None:
                post_stmt = post_stmt.where(Post.ward_number == ward_number)

            post_res = await self.db.execute(post_stmt.order_by(Post.created_at.desc()).limit(limit * 2))
            for p in post_res.scalars().all():
                stype = p.source_type.value if hasattr(p.source_type, "value") else str(p.source_type)
                if await visibility_resolver.can_view(self.db, stype, p.source_id, viewer, p):
                    posts.append(
                        SearchPostItem(
                            id=p.id,
                            body=p.body[:200],
                            author_id=p.author_id,
                            source_type=stype,
                            ward_number=p.ward_number,
                        )
                    )
                    if len(posts) >= limit:
                        break

        # 3. Format unified items
        items: List[SearchResultItem] = []
        for c in visible_comms:
            items.append(
                SearchResultItem(
                    id=c.id,
                    type="community",
                    title=c.name,
                    description=c.description[:150],
                    url_slug_or_id=c.slug,
                    ward_number=c.ward_number,
                )
            )

        for e in events:
            items.append(
                SearchResultItem(
                    id=e.id,
                    type="event",
                    title=e.title,
                    description=e.description[:150],
                    url_slug_or_id=e.id,
                    ward_number=e.ward_number,
                )
            )

        for u in users:
            items.append(
                SearchResultItem(
                    id=u.id,
                    type="user",
                    title=u.full_name,
                    description=f"@{u.username}",
                    url_slug_or_id=u.username,
                    ward_number=u.ward_number,
                )
            )

        for p in posts:
            items.append(
                SearchResultItem(
                    id=p.id,
                    type="post",
                    title=p.body[:60],
                    description=p.body,
                    url_slug_or_id=p.id,
                    ward_number=p.ward_number,
                )
            )

        total = len(visible_comms) + len(events) + len(users) + len(posts)
        return SearchResponse(
            query=clean_q,
            total=total,
            communities=visible_comms,
            events=events,
            users=users,
            posts=posts,
            items=items,
        )

    async def get_suggestions(
        self,
        prefix: str,
        limit: int = 5,
    ) -> List[SuggestionItem]:
        """Fast instant suggestions / autocomplete for search bar."""
        clean_p = prefix.strip()
        if len(clean_p) < 2:
            return []

        pattern = f"{clean_p.lower()}%"
        suggestions: List[SuggestionItem] = []

        # Community name suggestions (public only)
        stmt = (
            select(Community.id, Community.name)
            .where(
                Community.visibility == CommunityVisibility.PUBLIC,
                func.lower(Community.name).like(pattern),
            )
            .limit(limit)
        )
        res = await self.db.execute(stmt)
        for cid, name in res.all():
            suggestions.append(SuggestionItem(text=name, type="community", id=cid))

        # Event title suggestions (published public only)
        if len(suggestions) < limit:
            remaining = limit - len(suggestions)
            estmt = (
                select(Event.id, Event.title)
                .where(
                    Event.status == EventStatus.PUBLISHED,
                    Event.visibility == EventVisibility.PUBLIC,
                    func.lower(Event.title).like(pattern),
                )
                .limit(remaining)
            )
            eres = await self.db.execute(estmt)
            for eid, title in eres.all():
                suggestions.append(SuggestionItem(text=title, type="event", id=eid))

        return suggestions
