"""Pydantic schemas for the Notifications domain."""

from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.app.modules.notifications.models import NotificationType


class NotificationCreate(BaseModel):
    recipient_id: Optional[str] = None
    recipient_user_id: Optional[str] = None
    type: NotificationType
    actor_id: Optional[str] = None
    actor_user_id: Optional[str] = None
    target_type: str = "general"
    target_id: Optional[str] = None
    entity_id: Optional[str] = None
    message: Optional[str] = None
    payload: Dict[str, Any] = Field(default_factory=dict)
    group_key: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def normalize_create_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if not data.get("recipient_id") and data.get("recipient_user_id"):
                data["recipient_id"] = data["recipient_user_id"]
            if not data.get("actor_id") and data.get("actor_user_id"):
                data["actor_id"] = data["actor_user_id"]
            if not data.get("target_id") and data.get("entity_id"):
                data["target_id"] = data["entity_id"]
            if data.get("message") and "message" not in data.get("payload", {}):
                if "payload" not in data or not isinstance(data["payload"], dict):
                    data["payload"] = {}
                data["payload"]["message"] = data["message"]
        return data


class NotificationResponse(BaseModel):
    id: str
    recipient_id: str
    recipient_user_id: str
    type: NotificationType
    actor_id: Optional[str] = None
    actor_user_id: Optional[str] = None
    target_type: str
    target_id: str
    entity_id: str
    payload: Dict[str, Any]
    message: str = ""
    is_read: bool = False
    read_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="before")
    @classmethod
    def normalize_response_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if "recipient_user_id" not in data and "recipient_id" in data:
                data["recipient_user_id"] = data["recipient_id"]
            if "recipient_id" not in data and "recipient_user_id" in data:
                data["recipient_id"] = data["recipient_user_id"]
            if "actor_user_id" not in data and "actor_id" in data:
                data["actor_user_id"] = data["actor_id"]
            if "actor_id" not in data and "actor_user_id" in data:
                data["actor_id"] = data["actor_user_id"]
            if "entity_id" not in data and "target_id" in data:
                data["entity_id"] = data["target_id"]
            if "target_id" not in data and "entity_id" in data:
                data["target_id"] = data["entity_id"]
            if "is_read" not in data:
                data["is_read"] = data.get("read_at") is not None
            if "message" not in data:
                p = data.get("payload") or {}
                data["message"] = p.get("message", "") if isinstance(p, dict) else ""
        return data


class NotificationPreferenceSchema(BaseModel):
    user_id: str
    email_enabled: bool = True
    push_enabled: bool = True
    event_reminders: bool = True
    community_updates: bool = True
    government_notices: bool = True

    model_config = ConfigDict(from_attributes=True)


class NotificationPreferenceUpdate(BaseModel):
    email_enabled: Optional[bool] = None
    push_enabled: Optional[bool] = None
    event_reminders: Optional[bool] = None
    community_updates: Optional[bool] = None
    government_notices: Optional[bool] = None


class UnreadCountResponse(BaseModel):
    unread_count: int


class MarkReadResponse(BaseModel):
    marked_count: int
