"""Notification domain models."""

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, Optional
from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Index,
    String,
    Text,
)
from sqlalchemy.ext.hybrid import hybrid_property
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.models.base import BaseModel


class NotificationType(str, Enum):
    """Notification event classification."""
    COMMUNITY_INVITE = "community_invite"
    MEMBERSHIP_APPROVED = "membership_approved"
    MEMBERSHIP_REJECTED = "membership_rejected"
    EVENT_ANNOUNCEMENT = "event_announcement"
    EVENT_RSVP = "event_rsvp"
    EVENT_CANCELLED = "event_cancelled"
    EVENT_WAITLIST_PROMOTED = "event_waitlist_promoted"
    POST_REACTION = "post_reaction"
    POST_COMMENT = "post_comment"
    GOVERNMENT_NOTICE = "government_notice"
    SYSTEM_ALERT = "system_alert"


class Notification(BaseModel):
    """Notification entity."""
    __tablename__ = "notifications"

    recipient_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    type: Mapped[NotificationType] = mapped_column(
        SAEnum(NotificationType, name="notification_type", native_enum=False),
        nullable=False,
        index=True,
    )
    actor_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    target_type: Mapped[str] = mapped_column(String(50), nullable=False)  # 'community', 'event', 'post', 'notice'
    target_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    payload: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)

    # Optional grouping key for de-duplication/bundling (e.g. post:uuid:reactions)
    group_key: Mapped[Optional[str]] = mapped_column(String(150), nullable=True, index=True)

    @hybrid_property
    def recipient_user_id(self) -> str:
        return self.recipient_id

    @recipient_user_id.expression
    def recipient_user_id(cls):
        return cls.recipient_id

    @hybrid_property
    def actor_user_id(self) -> Optional[str]:
        return self.actor_id

    @actor_user_id.expression
    def actor_user_id(cls):
        return cls.actor_id

    @hybrid_property
    def entity_id(self) -> str:
        return self.target_id

    @entity_id.expression
    def entity_id(cls):
        return cls.target_id

    @hybrid_property
    def is_read(self) -> bool:
        return self.read_at is not None

    @is_read.expression
    def is_read(cls):
        return cls.read_at.is_not(None)

    @hybrid_property
    def message(self) -> str:
        if isinstance(self.payload, dict):
            return self.payload.get("message") or self.payload.get("title") or ""
        return ""


class NotificationPreference(BaseModel):
    """User preferences for notifications."""
    __tablename__ = "notification_preferences"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    email_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    push_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    event_reminders: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    community_updates: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    government_notices: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
