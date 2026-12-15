"""API endpoints for notifications domain."""

from typing import Any, List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.dependencies import get_current_user, get_current_user_optional
from backend.app.core.dependencies import get_db
from backend.app.core.exceptions import UnauthorizedException
from backend.app.schemas.common import ResponseEnvelope
from backend.app.models.user import User
from backend.app.modules.notifications.schemas import (
    MarkReadResponse,
    NotificationPreferenceSchema,
    NotificationPreferenceUpdate,
    NotificationResponse,
    UnreadCountResponse,
)
from backend.app.modules.notifications.service import NotificationService

router = APIRouter(tags=["notifications"])


@router.get("", response_model=List[NotificationResponse])
async def list_notifications(
    unread_only: bool = Query(False, description="Filter only unread notifications"),
    limit: int = Query(20, ge=1, le=100),
    cursor: Optional[str] = Query(None, description="Cursor for pagination"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[NotificationResponse]:
    """List current user's notifications with cursor pagination."""
    service = NotificationService(db)
    items, next_cursor = await service.list_notifications(
        recipient_id=current_user.id,
        unread_only=unread_only,
        limit=limit,
        cursor=cursor,
    )
    return items


@router.get("/unread-count", response_model=UnreadCountResponse)
async def get_unread_count(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UnreadCountResponse:
    """Get the number of unread notifications for the current user."""
    service = NotificationService(db)
    return await service.get_unread_count(recipient_id=current_user.id)


@router.post("/{notification_id}/read", response_model=bool)
async def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> bool:
    """Mark a specific notification as read."""
    service = NotificationService(db)
    result = await service.mark_as_read(recipient_id=current_user.id, notification_id=notification_id)
    await db.commit()
    return result


@router.post("/read-all", response_model=MarkReadResponse)
async def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MarkReadResponse:
    """Mark all notifications as read for current user."""
    service = NotificationService(db)
    result = await service.mark_all_as_read(recipient_id=current_user.id)
    await db.commit()
    return result


@router.get("/preferences", response_model=NotificationPreferenceSchema)
async def get_notification_preferences(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> NotificationPreferenceSchema:
    """Get user notification preferences."""
    service = NotificationService(db)
    return await service.get_preferences(user_id=current_user.id)


@router.put("/preferences", response_model=NotificationPreferenceSchema)
async def update_notification_preferences(
    payload: NotificationPreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> NotificationPreferenceSchema:
    """Update user notification preferences."""
    service = NotificationService(db)
    return await service.update_preferences(user_id=current_user.id, payload=payload)
