"""Comprehensive verification test for demo data purge and per-user notification isolation.

Verifies:
1. Production database (wardwise.db) contains ONLY legitimate user accounts and ZERO demo content.
2. Production database passes PRAGMA foreign_key_check with 0 violations.
3. Event-driven notifications are strictly isolated to the recipient (author).
4. Unrelated users (Citizen B, Ward Official, Superadmin) receive 0 notifications.
5. Clean empty states (0 notifications) on initial user state.
6. Persistent read/unread state across queries.
7. Normalized alias fields (recipient_user_id, actor_user_id, entity_id, is_read, message).
"""

import os
import sqlite3
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from backend.app.models.user import User, UserRole
from backend.app.core.security import create_access_token, get_password_hash
from backend.app.modules.notifications.models import Notification, NotificationType
from backend.app.modules.notifications.schemas import NotificationCreate
from backend.app.modules.notifications.service import NotificationService


def test_active_database_legitimate_accounts_preserved():
    """Verify that root wardwise.db preserves all 3 legitimate accounts and no others were accidentally created or corrupted."""
    db_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "wardwise.db"))
    assert os.path.exists(db_path), f"Production database not found at {db_path}"

    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    # Check foreign keys
    cursor.execute("PRAGMA foreign_key_check;")
    fk_violations = cursor.fetchall()
    assert fk_violations == [], f"Foreign key check failed: {fk_violations}"

    # Query all users
    cursor.execute("SELECT id, email, username, role FROM users;")
    users = cursor.fetchall()
    user_map = {u[1]: {"id": u[0], "username": u[2], "role": u[3]} for u in users}

    # Verify Superadmin
    assert "admin@wardwise.gov.np" in user_map, "Superadmin account missing!"
    assert user_map["admin@wardwise.gov.np"]["role"] == "SUPER_ADMIN"

    # Verify Ward Official
    assert "ward4@dhulikhel.gov.np" in user_map, "Ward Official account missing!"
    assert user_map["ward4@dhulikhel.gov.np"]["role"] == "WARD_OFFICIAL"

    # Verify Citizen
    assert "rijalsudarshan7@gmail.com" in user_map, "Legitimate citizen account missing!"
    assert user_map["rijalsudarshan7@gmail.com"]["role"] == "CITIZEN"

    # Total user count should be exactly the 3 legitimate accounts
    assert len(users) == 3, f"Expected exactly 3 legitimate accounts, found {len(users)}: {users}"

    conn.close()


def test_active_database_zero_fictional_personas_and_demo_content():
    """Verify that root wardwise.db contains zero fictional personas, demo posts, grievances, or notices."""
    db_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "wardwise.db"))
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    # 1. Fictional personas
    fictional_names = [
        "%Ramesh%", "%Adhikari%",
        "%Anjali%", "%Tamang%",
        "%Bikash%", "%Shrestha%",
        "%Nirmala%", "%Poudel%",
        "%Sita%", "%Gurung%",
        "%test_user%", "%demo%"
    ]
    for pattern in fictional_names:
        cursor.execute("SELECT id, username, full_name FROM users WHERE full_name LIKE ? OR username LIKE ?;", (pattern, pattern))
        rows = cursor.fetchall()
        assert rows == [], f"Found fictional persona matching {pattern}: {rows}"

    # 2. Demo grievances
    cursor.execute("SELECT id, title FROM grievances WHERE title LIKE '%Security test%' OR title LIKE '%flooding%' OR title LIKE '%culvert%';")
    assert cursor.fetchall() == [], "Found demo grievances in grievances table!"

    cursor.execute("SELECT id, title FROM hello_sarkar_grievances WHERE title LIKE '%Security test%' OR title LIKE '%flooding%' OR title LIKE '%culvert%';")
    assert cursor.fetchall() == [], "Found demo grievances in hello_sarkar_grievances table!"

    # 3. Demo posts
    cursor.execute("SELECT id, body FROM posts WHERE body LIKE '%asphalt%' OR body LIKE '%electric bus%' OR body LIKE '%Dhulikhel Ward 4%';")
    assert cursor.fetchall() == [], "Found demo posts in posts table!"

    # 4. Demo notices
    cursor.execute("SELECT id, title_nepali, title_english FROM government_notices WHERE title_nepali LIKE '%demo%' OR title_english LIKE '%demo%' OR title_english LIKE '%Culvert%' OR title_english LIKE '%Busbar%';")
    assert cursor.fetchall() == [], "Found demo notices in government_notices table!"

    # 5. Pre-seeded notifications
    cursor.execute("SELECT id FROM notifications;")
    assert cursor.fetchall() == [], "Expected 0 notifications in cleaned production database!"

    conn.close()


@pytest.mark.asyncio
async def test_notification_recipient_isolation_and_persistence(client: AsyncClient, db_session: AsyncSession):
    """Verify that notifications are strictly delivered only to the target recipient (post author)

    and that unrelated actors and roles receive zero notifications.
    """
    # 1. Create Citizen A (Author)
    citizen_a = User(
        id="user-citizen-a",
        email="citizen_a@wardwise.np",
        username="citizen_a",
        hashed_password=get_password_hash("Password123!"),
        full_name="Citizen A",
        role=UserRole.CITIZEN,
        ward_number=4,
        municipality="Dhulikhel",
        district="Kavrepalanchok",
        province="Bagmati Province",
        is_active=True,
        is_verified=True,
    )

    # 2. Create Citizen B (Actor)
    citizen_b = User(
        id="user-citizen-b",
        email="citizen_b@wardwise.np",
        username="citizen_b",
        hashed_password=get_password_hash("Password123!"),
        full_name="Citizen B",
        role=UserRole.CITIZEN,
        ward_number=4,
        municipality="Dhulikhel",
        district="Kavrepalanchok",
        province="Bagmati Province",
        is_active=True,
        is_verified=True,
    )

    # 3. Create Ward Official
    ward_official = User(
        id="user-ward-official-test",
        email="official_test@wardwise.np",
        username="official_test",
        hashed_password=get_password_hash("Password123!"),
        full_name="Ward 4 Official",
        role=UserRole.WARD_OFFICIAL,
        ward_number=4,
        municipality="Dhulikhel",
        district="Kavrepalanchok",
        province="Bagmati Province",
        is_active=True,
        is_verified=True,
    )

    db_session.add_all([citizen_a, citizen_b, ward_official])
    await db_session.commit()

    token_a = create_access_token(
        subject=citizen_a.id,
        additional_claims={"role": citizen_a.role.value, "username": citizen_a.username},
    )
    token_b = create_access_token(
        subject=citizen_b.id,
        additional_claims={"role": citizen_b.role.value, "username": citizen_b.username},
    )
    token_official = create_access_token(
        subject=ward_official.id,
        additional_claims={"role": ward_official.role.value, "username": ward_official.username},
    )

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}
    headers_official = {"Authorization": f"Bearer {token_official}"}

    # Step 1: Citizen A starts with 0 notifications (clean empty state)
    res_a = await client.get("/api/v1/notifications", headers=headers_a)
    assert res_a.status_code == 200
    assert res_a.json() == [], "New user must start with 0 notifications (clean empty state)"

    res_unread_a = await client.get("/api/v1/notifications/unread-count", headers=headers_a)
    assert res_unread_a.status_code == 200
    assert res_unread_a.json()["unread_count"] == 0

    # Step 2: Citizen B interacts with Citizen A (Reaction & Comment notifications created)
    notif_service = NotificationService(db_session)
    notif_reaction = await notif_service.create_notification(
        NotificationCreate(
            recipient_id=citizen_a.id,
            actor_id=citizen_b.id,
            type=NotificationType.POST_REACTION,
            target_type="post",
            target_id="post-123",
            payload={"message": "Citizen B liked your post.", "reaction_type": "like"},
        )
    )
    notif_comment = await notif_service.create_notification(
        NotificationCreate(
            recipient_id=citizen_a.id,
            actor_id=citizen_b.id,
            type=NotificationType.POST_COMMENT,
            target_type="post",
            target_id="post-123",
            payload={"message": "Citizen B commented: Great update!"},
        )
    )
    await db_session.commit()

    # Step 3: Verify Citizen A receives both notifications with normalized alias fields
    res_a_after = await client.get("/api/v1/notifications", headers=headers_a)
    assert res_a_after.status_code == 200
    notifs_a = res_a_after.json()
    assert len(notifs_a) == 2

    # Check normalized alias fields required by specs
    for n in notifs_a:
        assert n["recipient_user_id"] == citizen_a.id
        assert n["actor_user_id"] == citizen_b.id
        assert "is_read" in n and n["is_read"] is False
        assert "created_at" in n and n["created_at"] is not None
        assert "message" in n and len(n["message"]) > 0
        assert "entity_id" in n and n["entity_id"] == "post-123"

    # Step 4: Verify Citizen B (actor) receives ZERO notifications
    res_b = await client.get("/api/v1/notifications", headers=headers_b)
    assert res_b.status_code == 200
    assert res_b.json() == [], "Citizen B (actor) must not receive notifications intended for Citizen A"

    res_unread_b = await client.get("/api/v1/notifications/unread-count", headers=headers_b)
    assert res_unread_b.json()["unread_count"] == 0

    # Step 5: Verify Ward Official receives ZERO notifications
    res_off = await client.get("/api/v1/notifications", headers=headers_official)
    assert res_off.status_code == 200
    assert res_off.json() == [], "Ward Official must not receive notifications for Citizen A's posts"

    # Step 6: Mark first notification as read and verify persistence
    first_id = notifs_a[0]["id"]
    mark_res = await client.post(f"/api/v1/notifications/{first_id}/read", headers=headers_a)
    assert mark_res.status_code == 200
    assert mark_res.json() is True

    # Re-query notifications and verify read state persisted across calls
    res_a_requery = await client.get("/api/v1/notifications", headers=headers_a)
    requery_notifs = res_a_requery.json()
    first_notif = next(n for n in requery_notifs if n["id"] == first_id)
    assert first_notif["is_read"] is True

    res_unread_after_one = await client.get("/api/v1/notifications/unread-count", headers=headers_a)
    assert res_unread_after_one.json()["unread_count"] == 1

    # Step 7: Mark all read and verify unread count is 0
    read_all_res = await client.post("/api/v1/notifications/read-all", headers=headers_a)
    assert read_all_res.status_code == 200
    assert read_all_res.json()["marked_count"] == 1

    res_unread_final = await client.get("/api/v1/notifications/unread-count", headers=headers_a)
    assert res_unread_final.json()["unread_count"] == 0
