"""Hello Sarkar Grievance Preparation ORM models."""

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from sqlalchemy import DateTime, Enum as SAEnum, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.models.base import BaseModel, SoftDeleteMixin


class GrievanceStatus(str, Enum):
    SUBMITTED = "submitted"
    UNDER_REVIEW = "under_review"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"
    REJECTED = "rejected"
    # Legacy aliases for backwards compatibility
    DRAFT = "draft"
    READY = "ready"
    EXPORTED = "exported"
    SUBMITTED_BY_USER = "submitted_by_user"
    CLOSED = "closed"


class Grievance(BaseModel, SoftDeleteMixin):
    __tablename__ = "grievances"

    owner_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(100), default="general", nullable=False)
    authority: Mapped[str] = mapped_column(String(200), default="Municipality Office", nullable=False)
    ward_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    desired_outcome: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    attachments: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[GrievanceStatus] = mapped_column(
        SAEnum(GrievanceStatus, name="grievance_status", native_enum=False),
        default=GrievanceStatus.DRAFT,
        nullable=False,
        index=True,
    )
    reference_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    status_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class GrievanceEvent(BaseModel):
    __tablename__ = "grievance_events"

    grievance_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("grievances.id", ondelete="CASCADE"), nullable=False, index=True
    )
    actor_id: Mapped[str] = mapped_column(String(36), nullable=False)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    metadata_json: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
