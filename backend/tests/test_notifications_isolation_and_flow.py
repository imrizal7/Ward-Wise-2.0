"""Phase 3 Comprehensive Audit: Notification Recipient Isolation and Flow Verification."""

import uuid
from contextlib import asynccontextmanager
import pytest
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.exceptions import ForbiddenException
from backend.app.models.user import User, UserRole
from backend.app.modules.notifications.models import Notification, NotificationType
from backend.app.modules.notifications.schemas import NotificationCreate
from backend.app.modules.notifications.service import NotificationEventSubscriber, NotificationService


async def _create_user(db: AsyncSession, name: str, role: UserRole, ward_number: int = 4) -> User:
    u = User(
        id=str(uuid.uuid4()),
        email=f"{name}_{uuid.uuid4().hex[:6]}@example.com",
        username=f"{name}_{uuid.uuid4().hex[:6]}",
        hashed_password="hashed_pass_placeholder",
        full_name=f"User {name}",
        role=role,
        ward_number=ward_number,
        is_active=True,
        is_verified=True,
    )
    db.add(u)
    await db.flush()
    return u


@pytest.mark.asyncio
async def test_notification_indexes_exist(db_session: AsyncSession):
    """10. Verify appropriate database indexes exist on the notifications table."""
    result = await db_session.execute(text("PRAGMA index_list('notifications')"))
    indexes = [row[1] for row in result.fetchall()]
    assert "ix_notifications_recipient_id" in indexes
    assert "ix_notifications_read_at" in indexes
    assert "ix_notifications_target_id" in indexes
    assert "ix_notifications_type" in indexes


@pytest.mark.asyncio
async def test_four_role_recipient_isolation(db_session: AsyncSession):
    """1. Test isolation with two Citizens, a Ward Official, and a Superadmin.
    Confirm that no account receives another account's private notifications.
    """
    citizen1 = await _create_user(db_session, "citizen1", UserRole.CITIZEN, ward_number=4)
    citizen2 = await _create_user(db_session, "citizen2", UserRole.CITIZEN, ward_number=4)
    official = await _create_user(db_session, "official", UserRole.WARD_OFFICIAL, ward_number=4)
    superadmin = await _create_user(db_session, "superadmin", UserRole.SUPER_ADMIN, ward_number=1)

    svc = NotificationService(db_session)

    # Send a notification to each user
    users = [citizen1, citizen2, official, superadmin]
    for idx, user in enumerate(users):
        await svc.create_notification(
            NotificationCreate(
                recipient_id=user.id,
                type=NotificationType.SYSTEM_ALERT,
                target_type="system",
                target_id=f"target_{idx}",
                payload={"message": f"Private alert for {user.role.value} {user.id}"},
            )
        )
    await db_session.commit()

    # Verify each user only sees their own notifications
    for user in users:
        items, _ = await svc.list_notifications(recipient_id=user.id)
        assert len(items) == 1
        assert items[0].recipient_id == user.id
        assert items[0].recipient_user_id == user.id
        assert user.id in items[0].message
        for other in users:
            if other.id != user.id:
                assert other.id not in items[0].message


@pytest.mark.asyncio
async def test_user_cannot_read_or_modify_other_user_notifications(db_session: AsyncSession):
    """2. Users cannot read or modify another user's notifications."""
    citizen1 = await _create_user(db_session, "cit1", UserRole.CITIZEN)
    citizen2 = await _create_user(db_session, "cit2", UserRole.CITIZEN)

    svc = NotificationService(db_session)
    n1 = await svc.create_notification(
        NotificationCreate(
            recipient_id=citizen1.id,
            type=NotificationType.POST_REACTION,
            target_type="post",
            target_id="post_123",
            payload={"message": "Citizen 1 post was liked"},
        )
    )
    await db_session.commit()

    # citizen2 tries to mark citizen1's notification as read -> raises ForbiddenException
    with pytest.raises(ForbiddenException):
        await svc.mark_as_read(recipient_id=citizen2.id, notification_id=n1.id)

    # citizen2 marks all as read -> only affects citizen2, citizen1's remains unread
    res = await svc.mark_all_as_read(recipient_id=citizen2.id)
    assert res.marked_count == 0

    unread = await svc.get_unread_count(citizen1.id)
    assert unread.unread_count == 1


@pytest.mark.asyncio
async def test_post_reactions_and_comments_notify_post_author(db_session: AsyncSession):
    """3 & 4. Post reactions and comments notify the post author."""
    author = await _create_user(db_session, "author", UserRole.CITIZEN)
    reactor = await _create_user(db_session, "reactor", UserRole.CITIZEN)
    commenter = await _create_user(db_session, "commenter", UserRole.CITIZEN)

    @asynccontextmanager
    async def session_ctx():
        yield db_session

    sub = NotificationEventSubscriber(session_factory=session_ctx)

    # Reactor reacts to author's post
    await sub.handle_post_reaction(
        "post.reaction",
        {
            "author_id": author.id,
            "user_id": reactor.id,
            "post_id": "post_abc",
            "reaction_type": "like",
            "actor_name": reactor.full_name,
        },
    )

    # Commenter comments on author's post
    await sub.handle_post_comment(
        "post.comment",
        {
            "author_id": author.id,
            "user_id": commenter.id,
            "post_id": "post_abc",
            "comment_id": "comm_1",
            "actor_name": commenter.full_name,
        },
    )

    svc = NotificationService(db_session)
    items, _ = await svc.list_notifications(recipient_id=author.id)
    assert len(items) == 2
    types = [it.type for it in items]
    assert NotificationType.POST_REACTION in types
    assert NotificationType.POST_COMMENT in types

    # Neither reactor nor commenter should have notifications
    reactor_items, _ = await svc.list_notifications(recipient_id=reactor.id)
    assert len(reactor_items) == 0
    commenter_items, _ = await svc.list_notifications(recipient_id=commenter.id)
    assert len(commenter_items) == 0


@pytest.mark.asyncio
async def test_self_actions_do_not_generate_notifications(db_session: AsyncSession):
    """7. Self-actions do not generate inappropriate notifications."""
    author = await _create_user(db_session, "self_actor", UserRole.CITIZEN)

    @asynccontextmanager
    async def session_ctx():
        yield db_session

    sub = NotificationEventSubscriber(session_factory=session_ctx)

    # Author reacts to their own post
    await sub.handle_post_reaction(
        "post.reaction",
        {
            "author_id": author.id,
            "user_id": author.id,
            "post_id": "post_self",
            "reaction_type": "like",
        },
    )

    # Author comments on their own post
    await sub.handle_post_comment(
        "post.comment",
        {
            "author_id": author.id,
            "user_id": author.id,
            "post_id": "post_self",
            "comment_id": "comm_self",
        },
    )

    # Author mentions self
    await sub.handle_post_mention(
        "post.mention",
        {
            "mentioned_user_id": author.id,
            "actor_id": author.id,
            "post_id": "post_self",
        },
    )

    svc = NotificationService(db_session)
    items, _ = await svc.list_notifications(recipient_id=author.id)
    assert len(items) == 0


@pytest.mark.asyncio
async def test_grievance_updates_notify_owner_properly(db_session: AsyncSession):
    """5. Grievance updates and assignments notify the appropriate owner."""
    citizen = await _create_user(db_session, "grievant", UserRole.CITIZEN)
    official = await _create_user(db_session, "official_reviewer", UserRole.WARD_OFFICIAL)

    @asynccontextmanager
    async def session_ctx():
        yield db_session

    sub = NotificationEventSubscriber(session_factory=session_ctx)
    await sub.handle_grievance_event(
        "grievance.status_updated",
        {
            "owner_id": citizen.id,
            "grievance_id": "g-5555",
            "status": "in_progress",
            "reference_number": "REF-5555",
        },
    )

    svc = NotificationService(db_session)
    items, _ = await svc.list_notifications(recipient_id=citizen.id)
    assert len(items) == 1
    assert items[0].type == NotificationType.SYSTEM_ALERT
    assert "REF-5555" in items[0].message
    assert "IN_PROGRESS" in items[0].message

    # Official receives nothing
    official_items, _ = await svc.list_notifications(recipient_id=official.id)
    assert len(official_items) == 0


@pytest.mark.asyncio
async def test_notice_notifications_reach_intended_ward_recipients(db_session: AsyncSession):
    """6. Notice notifications reach only the intended recipients (ward-scoped)."""
    ward4_cit = await _create_user(db_session, "w4_cit", UserRole.CITIZEN, ward_number=4)
    ward5_cit = await _create_user(db_session, "w5_cit", UserRole.CITIZEN, ward_number=5)

    @asynccontextmanager
    async def session_ctx():
        yield db_session

    sub = NotificationEventSubscriber(session_factory=session_ctx)
    # Notice for Ward 4 only
    await sub.handle_notice_published(
        "notice.published",
        {
            "notice_id": "not-ward4",
            "ward_number": 4,
            "title": "Ward 4 Water Maintenance",
        },
    )

    svc = NotificationService(db_session)
    w4_items, _ = await svc.list_notifications(recipient_id=ward4_cit.id)
    assert len(w4_items) == 1
    assert "Ward 4 Water Maintenance" in w4_items[0].message

    # Ward 5 citizen must NOT receive this notification
    w5_items, _ = await svc.list_notifications(recipient_id=ward5_cit.id)
    assert len(w5_items) == 0


@pytest.mark.asyncio
async def test_mark_as_read_and_mark_all_persist_after_reload(db_session: AsyncSession):
    """8 & 9. Mark-as-read and mark-all-as-read persist after reload."""
    user = await _create_user(db_session, "persistence_cit", UserRole.CITIZEN)
    svc = NotificationService(db_session)

    n1 = await svc.create_notification(
        NotificationCreate(
            recipient_id=user.id,
            type=NotificationType.SYSTEM_ALERT,
            target_type="system",
            target_id="item_1",
            payload={"message": "Alert 1"},
        )
    )
    n2 = await svc.create_notification(
        NotificationCreate(
            recipient_id=user.id,
            type=NotificationType.SYSTEM_ALERT,
            target_type="system",
            target_id="item_2",
            payload={"message": "Alert 2"},
        )
    )
    await db_session.commit()

    # Verify unread count is 2
    unread = await svc.get_unread_count(user.id)
    assert unread.unread_count == 2

    # Mark n1 as read
    await svc.mark_as_read(user.id, n1.id)
    await db_session.commit()

    # Simulate reload: create a new service instance with db_session
    svc_reloaded = NotificationService(db_session)
    items, _ = await svc_reloaded.list_notifications(user.id)
    assert len(items) == 2
    n1_reloaded = next(i for i in items if i.id == n1.id)
    n2_reloaded = next(i for i in items if i.id == n2.id)
    assert n1_reloaded.is_read is True
    assert n1_reloaded.read_at is not None
    assert n2_reloaded.is_read is False
    assert n2_reloaded.read_at is None

    # Mark all read
    await svc_reloaded.mark_all_as_read(user.id)
    await db_session.commit()

    # Simulate reload again
    svc_reloaded_again = NotificationService(db_session)
    unread_again = await svc_reloaded_again.get_unread_count(user.id)
    assert unread_again.unread_count == 0
    items_again, _ = await svc_reloaded_again.list_notifications(user.id)
    assert all(it.is_read for it in items_again)
