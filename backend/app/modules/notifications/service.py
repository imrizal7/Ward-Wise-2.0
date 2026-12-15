"""Notification domain service and DomainEventBus consumer subscriber."""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.events import DomainEventBus, event_bus
from backend.app.core.exceptions import ForbiddenException, NotFoundException
from backend.app.modules.notifications.models import Notification, NotificationPreference, NotificationType
from backend.app.modules.notifications.repository import NotificationRepository
from backend.app.modules.notifications.schemas import (
    MarkReadResponse,
    NotificationCreate,
    NotificationPreferenceSchema,
    NotificationPreferenceUpdate,
    NotificationResponse,
    UnreadCountResponse,
)

logger = logging.getLogger("wardwise.notifications")


class NotificationChannelDispatcher:
    """Interface for out-of-band delivery channels (push, email) via JobQueue."""

    def __init__(self, job_queue: Optional[Any] = None) -> None:
        self.job_queue = job_queue

    async def dispatch_push(self, user_id: str, title: str, body: str, data: Optional[Dict[str, Any]] = None) -> None:
        if self.job_queue:
            await self.job_queue.enqueue("notifications.send_push", {"user_id": user_id, "title": title, "body": body, "data": data or {}})
        else:
            logger.debug(f"[Push Hook] Would send push to {user_id}: {title}")

    async def dispatch_email(self, user_id: str, subject: str, body: str) -> None:
        if self.job_queue:
            await self.job_queue.enqueue("notifications.send_email", {"user_id": user_id, "subject": subject, "body": body})
        else:
            logger.debug(f"[Email Hook] Would send email to {user_id}: {subject}")


class NotificationService:
    """Core domain service for user notifications and preference management."""

    def __init__(self, db: AsyncSession, repo: Optional[NotificationRepository] = None) -> None:
        self.db = db
        self.repo = repo or NotificationRepository(db)

    async def create_notification(self, payload: NotificationCreate) -> NotificationResponse:
        """Create notification with grouping / de-duplication rules:

        If group_key is provided and an unread notification exists with the same group_key,
        bundle into the existing notification by updating payload counts instead of spamming.
        """
        # Check user preferences
        prefs = await self.repo.get_preferences(payload.recipient_id)
        if prefs:
            if payload.type == NotificationType.EVENT_ANNOUNCEMENT and not prefs.event_reminders:
                # User turned off event reminders/announcements
                pass

        if payload.group_key:
            existing = await self.repo.find_existing_group(
                recipient_id=payload.recipient_id,
                group_key=payload.group_key,
                within_seconds=3600,
            )
            if existing:
                # Group/aggregate payload (e.g. increase count)
                current_payload = dict(existing.payload or {})
                current_count = current_payload.get("count", 1) + 1
                current_payload["count"] = current_count
                current_payload["latest_actor_id"] = payload.actor_id
                if "actors" in current_payload and payload.actor_id:
                    if payload.actor_id not in current_payload["actors"]:
                        current_payload["actors"].append(payload.actor_id)
                elif payload.actor_id:
                    current_payload["actors"] = [payload.actor_id]

                existing.payload = current_payload
                existing.updated_at = datetime.now(timezone.utc)
                await self.db.flush()
                return NotificationResponse.model_validate(existing)

        # Standard notification creation
        notification = Notification(
            recipient_id=payload.recipient_id or payload.recipient_user_id,
            type=payload.type,
            actor_id=payload.actor_id or payload.actor_user_id,
            target_type=payload.target_type,
            target_id=payload.target_id or payload.entity_id,
            payload=payload.payload,
            group_key=payload.group_key,
        )
        notification = await self.repo.create_notification(notification)
        return NotificationResponse.model_validate(notification)

    async def list_notifications(
        self,
        recipient_id: str,
        unread_only: bool = False,
        limit: int = 20,
        cursor: Optional[str] = None,
    ) -> Tuple[List[NotificationResponse], Optional[str]]:
        """List notifications with cursor pagination."""
        items = await self.repo.list_notifications(
            recipient_id=recipient_id,
            unread_only=unread_only,
            limit=limit + 1,  # fetch +1 to determine next cursor
            cursor=cursor,
        )

        has_next = len(items) > limit
        page_items = items[:limit]
        next_cursor = None
        if has_next and page_items:
            last = page_items[-1]
            next_cursor = f"{last.created_at.isoformat()}|{last.id}"

        return [NotificationResponse.model_validate(n) for n in page_items], next_cursor

    async def get_unread_count(self, recipient_id: str) -> UnreadCountResponse:
        """Get unread count for badge indicators."""
        count = await self.repo.count_unread(recipient_id)
        return UnreadCountResponse(unread_count=count)

    async def mark_as_read(self, recipient_id: str, notification_id: str) -> bool:
        """Mark a notification as read."""
        success = await self.repo.mark_as_read(notification_id, recipient_id)
        if not success:
            # Check if notification exists at all
            n = await self.repo.get_by_id(notification_id)
            if not n:
                raise NotFoundException("Notification not found")
            if n.recipient_id != recipient_id:
                raise ForbiddenException("Cannot access notifications of another user")
        return success

    async def mark_all_as_read(self, recipient_id: str) -> MarkReadResponse:
        """Mark all notifications as read for a user."""
        count = await self.repo.mark_all_as_read(recipient_id)
        return MarkReadResponse(marked_count=count)

    async def get_preferences(self, user_id: str) -> NotificationPreferenceSchema:
        """Get preferences or defaults."""
        prefs = await self.repo.get_preferences(user_id)
        if not prefs:
            return NotificationPreferenceSchema(user_id=user_id)
        return NotificationPreferenceSchema.model_validate(prefs)

    async def update_preferences(
        self, user_id: str, payload: NotificationPreferenceUpdate
    ) -> NotificationPreferenceSchema:
        """Update notification preferences."""
        prefs = await self.repo.create_or_update_preferences(
            user_id=user_id,
            **payload.model_dump(exclude_unset=True),
        )
        return NotificationPreferenceSchema.model_validate(prefs)


# =============================================================================
# DomainEventBus Consumer Subscriber
# =============================================================================

class NotificationEventSubscriber:
    """Translates domain events into user notifications."""

    def __init__(self, session_factory: Any, bus: DomainEventBus = event_bus) -> None:
        self.session_factory = session_factory
        self.bus = bus

    def register_listeners(self) -> None:
        """Subscribe event handlers to domain event types."""
        self.bus.subscribe("event.rsvp", self.handle_event_rsvp)
        self.bus.subscribe("event.waitlist_promoted", self.handle_waitlist_promoted)
        self.bus.subscribe("event.cancelled", self.handle_event_cancelled)
        self.bus.subscribe("community.membership_approved", self.handle_membership_approved)
        self.bus.subscribe("community.joined", self.handle_community_joined)
        self.bus.subscribe("post.reaction", self.handle_post_reaction)
        self.bus.subscribe("post.comment", self.handle_post_comment)
        self.bus.subscribe("post.mention", self.handle_post_mention)
        self.bus.subscribe("notice.published", self.handle_notice_published)
        self.bus.subscribe("notice.deadline_approaching", self.handle_notice_deadline_approaching)
        self.bus.subscribe("grievance.draft_ready", self.handle_grievance_event)
        self.bus.subscribe("grievance.exported", self.handle_grievance_event)
        self.bus.subscribe("grievance.status_updated", self.handle_grievance_event)

    async def handle_event_rsvp(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify organizer of new RSVP."""
        organizer_id = payload.get("organizer_id")
        user_id = payload.get("user_id")
        if not organizer_id or organizer_id == user_id:
            return

        async with self.session_factory() as db:
            service = NotificationService(db)
            await service.create_notification(
                NotificationCreate(
                    recipient_id=organizer_id,
                    type=NotificationType.EVENT_RSVP,
                    actor_id=user_id,
                    target_type="event",
                    target_id=payload["event_id"],
                    payload={
                        "event_title": payload.get("event_title", "Event"),
                        "status": payload.get("status", "going"),
                        "message": f"A user updated their RSVP to {payload.get('status')}",
                    },
                    group_key=f"event:{payload['event_id']}:rsvps",
                )
            )
            await db.commit()

    async def handle_waitlist_promoted(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify user they got off the waitlist."""
        user_id = payload.get("user_id")
        if not user_id:
            return

        async with self.session_factory() as db:
            service = NotificationService(db)
            await service.create_notification(
                NotificationCreate(
                    recipient_id=user_id,
                    type=NotificationType.EVENT_WAITLIST_PROMOTED,
                    target_type="event",
                    target_id=payload["event_id"],
                    payload={
                        "event_title": payload.get("event_title", "Event"),
                        "message": "A spot opened up! Your RSVP has been confirmed for the event.",
                    },
                )
            )
            await db.commit()

    async def handle_event_cancelled(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Broadcast cancellation event notification."""
        pass  # Typically fans out to RSVPs in worker background job

    async def handle_membership_approved(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify user that community membership was approved."""
        user_id = payload.get("user_id")
        if not user_id:
            return
        async with self.session_factory() as db:
            service = NotificationService(db)
            await service.create_notification(
                NotificationCreate(
                    recipient_id=user_id,
                    type=NotificationType.MEMBERSHIP_APPROVED,
                    actor_id=payload.get("approved_by_id"),
                    target_type="community",
                    target_id=payload["community_id"],
                    payload={
                        "community_name": payload.get("community_name", "Community"),
                        "message": "Your membership request was approved!",
                    },
                )
            )
            await db.commit()

    async def handle_community_joined(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify owner that a user joined their community."""
        owner_id = payload.get("owner_id")
        user_id = payload.get("user_id")
        if not owner_id or owner_id == user_id:
            return
        async with self.session_factory() as db:
            service = NotificationService(db)
            await service.create_notification(
                NotificationCreate(
                    recipient_id=owner_id,
                    type=NotificationType.COMMUNITY_INVITE,
                    actor_id=user_id,
                    target_type="community",
                    target_id=payload["community_id"],
                    payload={
                        "community_name": payload.get("community_name", "Community"),
                        "message": f"{payload.get('user_name', 'A citizen')} joined {payload.get('community_name', 'your community')}.",
                    },
                )
            )
            await db.commit()

    async def handle_post_reaction(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify post author with reaction grouping."""
        author_id = payload.get("author_id")
        actor_id = payload.get("user_id")
        if not author_id or author_id == actor_id:
            return

        actor_name = payload.get("actor_name", "A citizen")
        async with self.session_factory() as db:
            service = NotificationService(db)
            await service.create_notification(
                NotificationCreate(
                    recipient_id=author_id,
                    type=NotificationType.POST_REACTION,
                    actor_id=actor_id,
                    target_type="post",
                    target_id=payload["post_id"],
                    payload={
                        "reaction_type": payload.get("reaction_type", "like"),
                        "actor_name": actor_name,
                        "message": f"{actor_name} reacted to your post.",
                    },
                    group_key=f"post:{payload['post_id']}:reactions",
                )
            )
            await db.commit()

    async def handle_post_comment(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify post author of comment."""
        author_id = payload.get("author_id")
        actor_id = payload.get("user_id")
        if not author_id or author_id == actor_id:
            return

        actor_name = payload.get("actor_name", "A citizen")
        async with self.session_factory() as db:
            service = NotificationService(db)
            await service.create_notification(
                NotificationCreate(
                    recipient_id=author_id,
                    type=NotificationType.POST_COMMENT,
                    actor_id=actor_id,
                    target_type="post",
                    target_id=payload["post_id"],
                    payload={
                        "comment_id": payload.get("comment_id"),
                        "actor_name": actor_name,
                        "message": f"{actor_name} commented on your post.",
                    },
                    group_key=f"post:{payload['post_id']}:comments",
                )
            )
            await db.commit()

    async def handle_post_mention(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify mentioned user."""
        mentioned_user_id = payload.get("mentioned_user_id")
        actor_id = payload.get("actor_id")
        if not mentioned_user_id or mentioned_user_id == actor_id:
            return

        async with self.session_factory() as db:
            service = NotificationService(db)
            await service.create_notification(
                NotificationCreate(
                    recipient_id=mentioned_user_id,
                    type=NotificationType.POST_COMMENT,
                    actor_id=actor_id,
                    target_type="post",
                    target_id=payload["post_id"],
                    payload={"message": "You were mentioned in a post or comment."},
                    group_key=f"post:{payload['post_id']}:mention:{mentioned_user_id}",
                )
            )
            await db.commit()

    async def handle_notice_published(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify citizens when a government notice is published."""
        notice_id = payload.get("notice_id")
        ward_number = payload.get("ward_number")
        title = payload.get("title", "New Government Notice")
        if not notice_id:
            return

        from backend.app.models.user import User
        from sqlalchemy import select

        async with self.session_factory() as db:
            stmt = select(User.id).where(User.is_active == True)
            if ward_number is not None:
                stmt = stmt.where(User.ward_number == ward_number)
            res = await db.execute(stmt.limit(500))
            user_ids = [row[0] for row in res.all()]

            service = NotificationService(db)
            for uid in user_ids:
                await service.create_notification(
                    NotificationCreate(
                        recipient_id=uid,
                        type=NotificationType.GOVERNMENT_NOTICE,
                        target_type="notice",
                        target_id=notice_id,
                        payload={
                            "title": title,
                            "ward_number": ward_number,
                            "message": f"New Official Notice: {title}",
                        },
                        group_key=f"notice:{notice_id}",
                    )
                )
            await db.commit()

    async def handle_notice_deadline_approaching(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify citizens of an approaching government notice deadline."""
        notice_id = payload.get("notice_id")
        ward_number = payload.get("ward_number")
        title = payload.get("title", "Notice Deadline Approaching")
        if not notice_id:
            return

        from backend.app.models.user import User
        from sqlalchemy import select

        async with self.session_factory() as db:
            stmt = select(User.id).where(User.is_active == True)
            if ward_number is not None:
                stmt = stmt.where(User.ward_number == ward_number)
            res = await db.execute(stmt.limit(500))
            user_ids = [row[0] for row in res.all()]

            service = NotificationService(db)
            for uid in user_ids:
                await service.create_notification(
                    NotificationCreate(
                        recipient_id=uid,
                        type=NotificationType.GOVERNMENT_NOTICE,
                        target_type="notice",
                        target_id=notice_id,
                        payload={
                            "title": title,
                            "ward_number": ward_number,
                            "message": f"Deadline Approaching: {title}",
                        },
                        group_key=f"notice:{notice_id}:deadline:{uid}",
                    )
                )
            await db.commit()


    async def handle_grievance_event(self, event_type: str, payload: Dict[str, Any]) -> None:
        """Notify grievance owner with IDs only (never include grievance text)."""
        owner_id = payload.get("owner_id")
        grievance_id = payload.get("grievance_id")
        if not owner_id or not grievance_id:
            return

        status_val = payload.get("status", "updated")
        ref_num = payload.get("reference_number") or grievance_id[:8]
        async with self.session_factory() as db:
            service = NotificationService(db)
            await service.create_notification(
                NotificationCreate(
                    recipient_id=owner_id,
                    type=NotificationType.SYSTEM_ALERT,
                    target_type="grievance",
                    target_id=grievance_id,
                    payload={
                        "grievance_id": grievance_id,
                        "event": event_type,
                        "status": status_val,
                        "actor_name": "Ward Official",
                        "message": f"Your grievance #{ref_num} was updated to {status_val.upper()}.",
                    },
                    group_key=f"grievance:{grievance_id}:{event_type}",
                )
            )
            await db.commit()
