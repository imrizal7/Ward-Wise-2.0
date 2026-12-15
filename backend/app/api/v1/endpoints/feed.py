from typing import Any, Optional, Union
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.dependencies import get_current_user_optional, get_db
from backend.app.models.user import User
from backend.app.schemas.common import CursorPaginatedResponse, PaginatedResponse
from backend.app.schemas.post import FeedFilterParams, PostResponse
from backend.app.services.feed_service import feed_service
from backend.app.services.post_service import post_service

router = APIRouter()


@router.get("", response_model=Union[CursorPaginatedResponse[PostResponse], PaginatedResponse[PostResponse]])
@router.get("/", response_model=Union[CursorPaginatedResponse[PostResponse], PaginatedResponse[PostResponse]], include_in_schema=False)
async def get_feed(
    scope: Optional[str] = Query(None, description="'all' | 'national' | 'ward' | 'community'"),
    ward_number: Optional[int] = Query(None, description="Filter by ward number"),
    municipality: Optional[str] = Query(None, description="Filter by municipality name"),
    community_id: Optional[str] = Query(None, description="Filter by community id"),
    source_type: Optional[str] = Query(None, description="Filter by source type"),
    post_type: Optional[str] = Query(None, description="Filter by post type, e.g. 'notice'"),
    cursor: Optional[str] = Query(None, description="Opaque pagination cursor token"),
    limit: Optional[int] = Query(None, ge=1, le=100, description="Items to fetch with cursor"),
    page: Optional[int] = Query(None, ge=1, description="Page number for page/limit pagination"),
    page_size: Optional[int] = Query(None, ge=1, le=100, description="Items per page for page/limit pagination"),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve global or localized pulse feed with cursor or page pagination."""
    # If client passed page or page_size without cursor, support page-based pagination for backwards compatibility
    if page is not None or (page_size is not None and cursor is None and limit is None):
        p = page or 1
        ps = page_size or 20
        filters = FeedFilterParams(
            scope=scope,
            ward_number=ward_number,
            municipality=municipality,
            community_id=community_id,
            source_type=source_type,
            post_type=post_type,
            page=p,
            page_size=ps,
        )
        items, total = await feed_service.get_feed(db, current_user, filters)
        return PaginatedResponse[PostResponse](
            items=items,
            total=total,
            page=p,
            page_size=ps,
            has_next=(p * ps) < total,
        )

    # Otherwise default to Canonical Cursor Pagination
    actual_limit = limit or 20
    filters = FeedFilterParams(
        scope=scope,
        ward_number=ward_number,
        municipality=municipality,
        community_id=community_id,
        source_type=source_type,
        post_type=post_type,
        cursor=cursor,
    )
    return await post_service.list_global_feed(
        db=db,
        cursor=cursor,
        viewer=current_user,
        limit=actual_limit,
        filters=filters,
    )
