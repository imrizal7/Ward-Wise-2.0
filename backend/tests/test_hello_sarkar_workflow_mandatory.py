"""Mandatory 14-Step 4-Account Workflow and Security Matrix Test for Hello Sarkar.

Option A: Internal Grievance Management in WardWise 2.0.
Verifies the complete end-to-end cycle:
1. Citizen 1 (Ramesh Adhikari, Ward 4) logs in.
2. Citizen 1 submits a grievance with an actual uploaded image attachment.
3. Confirm a real database record is created with reference number and persistence.
4. Citizen 2 (Anjali Tamang, Ward 2) logs in.
5. Confirm Citizen 2 cannot access Citizen 1's private grievance (IDOR protection).
6. Ward Official (Ward 4 Official) logs in.
7. Ward Official sees Citizen 1's grievance in the Ward 4 queue.
8. Ward Official opens grievance details and views the actual image attachment.
9. Ward Official updates status (under_review -> in_progress -> resolved) and adds official notes.
10. Verify status updates and action audit events are persisted in the database.
11. Citizen 1 logs back in.
12. Citizen 1 sees updated status, official response notes, and receives a real notification.
13. Refresh/persistence verification confirms everything persists across sessions.
14. Super Admin (Super Admin) logs in and inspects overall stats and grievance oversight.

Additional Security Matrix Tests:
- Citizen cannot self-resolve or self-reject.
- Ward Official cannot access other wards without authorization (Ward 4 Official accessing Ward 2 queue).
"""

import io
import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy import select

import backend.app.main
from backend.app.main import app
from backend.app.db.session import AsyncSessionLocal
from backend.app.modules.grievances.models import Grievance, GrievanceEvent, GrievanceStatus
from backend.app.modules.notifications.models import Notification


from backend.app.models.user import User, UserRole
from backend.app.core.security import get_password_hash


@pytest.mark.asyncio
async def test_complete_hello_sarkar_14_step_workflow(db_session):
    # Seed isolated test users into test database
    u1 = User(
        id="user-ramesh",
        email="ramesh@example.com",
        username="ramesh_adhikari",
        full_name="Ramesh Adhikari",
        hashed_password=get_password_hash("Password123!"),
        role=UserRole.CITIZEN,
        is_active=True,
        is_verified=True,
        municipality="Dhulikhel",
        ward_number=4,
    )
    u2 = User(
        id="user-anjali",
        email="anjali@example.com",
        username="anjali_tamang",
        full_name="Anjali Tamang",
        hashed_password=get_password_hash("Password123!"),
        role=UserRole.CITIZEN,
        is_active=True,
        is_verified=True,
        municipality="Lalitpur",
        ward_number=2,
    )
    u3 = User(
        id="user-ward-official",
        email="ward4@dhulikhel.gov.np",
        username="ward4_official",
        full_name="Ward 4 Officer",
        hashed_password=get_password_hash("WardPass123!"),
        role=UserRole.WARD_OFFICIAL,
        is_active=True,
        is_verified=True,
        municipality="Dhulikhel",
        ward_number=4,
    )
    u4 = User(
        id="user-superadmin",
        email="admin@wardwise.gov.np",
        username="superadmin",
        full_name="Super Admin",
        hashed_password=get_password_hash("AdminPass123!"),
        role=UserRole.SUPER_ADMIN,
        is_active=True,
        is_verified=True,
        municipality="Dhulikhel",
        ward_number=4,
    )
    db_session.add_all([u1, u2, u3, u4])
    await db_session.commit()

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # =========================================================================
        # STEP 1: Citizen 1 (Ramesh Adhikari, Ward 4) logs in
        # =========================================================================
        login_res = await client.post(
            "/api/v1/auth/login",
            json={"email_or_username": "ramesh@example.com", "password": "Password123!"},
        )
        assert login_res.status_code == 200, f"Citizen 1 login failed: {login_res.text}"
        c1_token = login_res.json()["access_token"]
        c1_headers = {"Authorization": f"Bearer {c1_token}"}

        # =========================================================================
        # STEP 2: Citizen 1 submits grievance with an actual uploaded image
        # =========================================================================
        # Upload actual image file
        dummy_png = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4"
            b"\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        upload_res = await client.post(
            "/api/v1/storage/upload",
            headers=c1_headers,
            files={"file": ("culvert_damage.png", io.BytesIO(dummy_png), "image/png")},
        )
        assert upload_res.status_code in [200, 201], f"Image upload failed: {upload_res.text}"
        attachment_url = upload_res.json()["url"]
        assert attachment_url, "Attachment URL must be returned"

        # Submit grievance
        grievance_payload = {
            "title": "Severe road flooding near Ward 4 health post culvert",
            "category": "Roads & Public Infrastructure",
            "description": "Drainage blocked by debris causing heavy runoff across the road during monsoon rains. Impassable for small vehicles.",
            "authority": "Dhulikhel Municipality Ward No. 4 Office",
            "ward_number": 4,
            "attachments": [attachment_url],
        }
        submit_res = await client.post(
            "/api/v1/hello-sarkar",
            headers=c1_headers,
            json=grievance_payload,
        )
        assert submit_res.status_code == 201, f"Submission failed: {submit_res.text}"
        created_grievance = submit_res.json()
        grievance_id = created_grievance["id"]
        ref_number = created_grievance["reference_number"]

        assert grievance_id, "Grievance ID must be returned"
        assert ref_number.startswith("HS-"), f"Reference number must start with HS-, got {ref_number}"
        assert created_grievance["status"] == "submitted"
        assert created_grievance["ward_number"] == 4
        assert created_grievance["attachments"] == [attachment_url]

        # =========================================================================
        # STEP 3: Confirm real database record created and persisted
        # =========================================================================
        async with AsyncSessionLocal() as db:
            result = await db.execute(select(Grievance).where(Grievance.id == grievance_id))
            db_grievance = result.scalar_one_or_none()
            assert db_grievance is not None, "Grievance must exist in the database"
            assert db_grievance.title == grievance_payload["title"]
            assert db_grievance.status == GrievanceStatus.SUBMITTED
            assert db_grievance.ward_number == 4
            assert db_grievance.attachments == [attachment_url]
            assert db_grievance.created_at is not None
            assert db_grievance.updated_at is not None

        # =========================================================================
        # STEP 4: Citizen 2 (Anjali Tamang, Ward 2) logs in
        # =========================================================================
        login_res_c2 = await client.post(
            "/api/v1/auth/login",
            json={"email_or_username": "anjali@example.com", "password": "Password123!"},
        )
        assert login_res_c2.status_code == 200, f"Citizen 2 login failed: {login_res_c2.text}"
        c2_token = login_res_c2.json()["access_token"]
        c2_headers = {"Authorization": f"Bearer {c2_token}"}

        # =========================================================================
        # STEP 5: Confirm Citizen 2 CANNOT access Citizen 1's private grievance
        # =========================================================================
        # Direct access to Citizen 1's grievance -> 404 (or 403)
        c2_get_res = await client.get(
            f"/api/v1/hello-sarkar/{grievance_id}",
            headers=c2_headers,
        )
        assert c2_get_res.status_code in [403, 404], (
            f"Citizen 2 must NOT access Citizen 1's grievance, got {c2_get_res.status_code}"
        )

        # Citizen 2's "My Grievances" list must NOT include Citizen 1's grievance
        c2_list_res = await client.get(
            "/api/v1/hello-sarkar",
            headers=c2_headers,
        )
        assert c2_list_res.status_code == 200
        c2_ids = [g["id"] for g in c2_list_res.json()]
        assert grievance_id not in c2_ids, "Citizen 1's grievance leaked into Citizen 2's list!"

        # Citizen 2 cannot access admin queue
        c2_admin_queue = await client.get("/api/v1/hello-sarkar/admin/queue", headers=c2_headers)
        assert c2_admin_queue.status_code == 403, "Citizen must not access admin queue"

        # =========================================================================
        # STEP 6: Ward Official (Ward 4) logs in
        # =========================================================================
        login_res_ward = await client.post(
            "/api/v1/auth/login",
            json={"email_or_username": "ward4@dhulikhel.gov.np", "password": "WardPass123!"},
        )
        assert login_res_ward.status_code == 200, f"Ward Official login failed: {login_res_ward.text}"
        ward_token = login_res_ward.json()["access_token"]
        ward_headers = {"Authorization": f"Bearer {ward_token}"}

        # =========================================================================
        # STEP 7: Ward Official sees grievance in Ward 4 queue
        # =========================================================================
        ward_queue_res = await client.get(
            "/api/v1/hello-sarkar/admin/queue",
            headers=ward_headers,
        )
        assert ward_queue_res.status_code == 200, f"Queue lookup failed: {ward_queue_res.text}"
        queue_items = ward_queue_res.json()
        target_in_queue = next((item for item in queue_items if item["id"] == grievance_id), None)
        assert target_in_queue is not None, "Grievance must be in Ward 4 official queue"
        assert target_in_queue["ward_number"] == 4

        # =========================================================================
        # STEP 8: Ward Official opens grievance details and views attachment
        # =========================================================================
        ward_detail_res = await client.get(
            f"/api/v1/hello-sarkar/admin/{grievance_id}",
            headers=ward_headers,
        )
        assert ward_detail_res.status_code == 200, f"Official detail lookup failed: {ward_detail_res.text}"
        official_detail = ward_detail_res.json()
        assert official_detail["id"] == grievance_id
        assert official_detail["attachments"] == [attachment_url]
        assert official_detail["citizen_name"] is not None

        # =========================================================================
        # STEP 9: Ward Official updates status and adds official response
        # =========================================================================
        # Transition 1: Under Review
        review_res = await client.patch(
            f"/api/v1/hello-sarkar/admin/{grievance_id}/status",
            headers=ward_headers,
            json={
                "status": "under_review",
                "status_notes": "Ward 4 technical team assigned for field assessment.",
            },
        )
        assert review_res.status_code == 200
        assert review_res.json()["status"] == "under_review"

        # Transition 2: In Progress
        progress_res = await client.patch(
            f"/api/v1/hello-sarkar/admin/{grievance_id}/status",
            headers=ward_headers,
            json={
                "status": "in_progress",
                "status_notes": "Culvert clearing and drainage unblocking underway by road maintenance squad.",
            },
        )
        assert progress_res.status_code == 200
        assert progress_res.json()["status"] == "in_progress"

        # Transition 3: Resolved
        resolve_res = await client.patch(
            f"/api/v1/hello-sarkar/admin/{grievance_id}/status",
            headers=ward_headers,
            json={
                "status": "resolved",
                "status_notes": "Debris completely cleared, new concrete cover installed, and runoff restored.",
            },
        )
        assert resolve_res.status_code == 200
        resolved_data = resolve_res.json()
        assert resolved_data["status"] == "resolved"
        assert "Debris completely cleared" in resolved_data["status_notes"]

        # =========================================================================
        # STEP 10: Verify action history and audit events in database
        # =========================================================================
        events_res = await client.get(
            f"/api/v1/hello-sarkar/{grievance_id}/events",
            headers=ward_headers,
        )
        assert events_res.status_code == 200
        events = events_res.json()
        action_names = [e["action"] for e in events]
        assert "grievance.submitted" in action_names
        assert "grievance.status_under_review" in action_names
        assert "grievance.status_in_progress" in action_names
        assert "grievance.status_resolved" in action_names

        # =========================================================================
        # STEP 11: Citizen 1 logs back in
        # =========================================================================
        c1_relogin_res = await client.post(
            "/api/v1/auth/login",
            json={"email_or_username": "ramesh@example.com", "password": "Password123!"},
        )
        assert c1_relogin_res.status_code == 200
        c1_fresh_token = c1_relogin_res.json()["access_token"]
        c1_fresh_headers = {"Authorization": f"Bearer {c1_fresh_token}"}

        # =========================================================================
        # STEP 12: Citizen 1 sees updated status, official note, and notification
        # =========================================================================
        # Inspect grievance via citizen endpoint
        c1_detail_res = await client.get(
            f"/api/v1/hello-sarkar/{grievance_id}",
            headers=c1_fresh_headers,
        )
        assert c1_detail_res.status_code == 200
        c1_detail = c1_detail_res.json()
        assert c1_detail["status"] == "resolved"
        assert "Debris completely cleared" in c1_detail["status_notes"]

        # Inspect citizen notifications
        notifs_res = await client.get("/api/v1/notifications", headers=c1_fresh_headers)
        assert notifs_res.status_code == 200
        notifications = notifs_res.json()
        grievance_notif = next(
            (n for n in notifications if n.get("target_id") == grievance_id or "grievance" in n.get("title", "").lower()),
            None,
        )
        assert grievance_notif is not None, "Citizen must receive a notification for grievance status update"

        # =========================================================================
        # STEP 13: Refresh/Persistence check via direct database session
        # =========================================================================
        async with AsyncSessionLocal() as db:
            result = await db.execute(select(Grievance).where(Grievance.id == grievance_id))
            persisted = result.scalar_one_or_none()
            assert persisted is not None
            assert persisted.status == GrievanceStatus.RESOLVED
            assert persisted.status_notes is not None
            assert "concrete cover installed" in persisted.status_notes

        # =========================================================================
        # STEP 14: Super Admin oversight
        # =========================================================================
        login_res_admin = await client.post(
            "/api/v1/auth/login",
            json={"email_or_username": "admin@wardwise.gov.np", "password": "AdminPass123!"},
        )
        assert login_res_admin.status_code == 200
        admin_token = login_res_admin.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        # Check stats across all wards
        stats_res = await client.get("/api/v1/hello-sarkar/admin/stats", headers=admin_headers)
        assert stats_res.status_code == 200
        stats = stats_res.json()
        assert stats["total_count"] >= 1
        assert stats["resolved_count"] >= 1

        # Super Admin checks Ward 4 queue specifically
        admin_queue_res = await client.get(
            "/api/v1/hello-sarkar/admin/queue?ward_number=4",
            headers=admin_headers,
        )
        assert admin_queue_res.status_code == 200
        admin_queue_ids = [g["id"] for g in admin_queue_res.json()]
        assert grievance_id in admin_queue_ids

        # Super Admin inspects the grievance directly
        admin_detail_res = await client.get(
            f"/api/v1/hello-sarkar/admin/{grievance_id}",
            headers=admin_headers,
        )
        assert admin_detail_res.status_code == 200
        assert admin_detail_res.json()["id"] == grievance_id


@pytest.mark.asyncio
async def test_hello_sarkar_security_matrix(db_session):
    """Verify backend authorization boundaries:
    - Citizen cannot self-resolve or modify status.
    - Ward Official cannot access queues for other wards.
    - Citizens cannot access admin endpoints.
    """
    u1 = User(
        id="user-ramesh",
        email="ramesh@example.com",
        username="ramesh_adhikari",
        full_name="Ramesh Adhikari",
        hashed_password=get_password_hash("Password123!"),
        role=UserRole.CITIZEN,
        is_active=True,
        is_verified=True,
        municipality="Dhulikhel",
        ward_number=4,
    )
    u3 = User(
        id="user-ward-official",
        email="ward4@dhulikhel.gov.np",
        username="ward4_official",
        full_name="Ward 4 Officer",
        hashed_password=get_password_hash("WardPass123!"),
        role=UserRole.WARD_OFFICIAL,
        is_active=True,
        is_verified=True,
        municipality="Dhulikhel",
        ward_number=4,
    )
    db_session.add_all([u1, u3])
    await db_session.commit()

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Citizen 1 login
        c1_login = await client.post(
            "/api/v1/auth/login",
            json={"email_or_username": "ramesh@example.com", "password": "Password123!"},
        )
        c1_headers = {"Authorization": f"Bearer {c1_login.json()['access_token']}"}

        # Create a grievance
        g_res = await client.post(
            "/api/v1/hello-sarkar",
            headers=c1_headers,
            json={
                "title": "Security test grievance",
                "category": "Water & Sanitation",
                "description": "Checking security enforcement on status modification.",
                "authority": "Ward 4 Office",
                "ward_number": 4,
            },
        )
        assert g_res.status_code == 201
        g_id = g_res.json()["id"]

        # 1. Citizen attempts to call admin status update -> 403 Forbidden
        citizen_hack_status = await client.patch(
            f"/api/v1/hello-sarkar/admin/{g_id}/status",
            headers=c1_headers,
            json={"status": "resolved", "status_notes": "Self resolved"},
        )
        assert citizen_hack_status.status_code == 403, (
            f"Citizen must NOT be allowed to update grievance status, got {citizen_hack_status.status_code}"
        )

        # 2. Citizen attempts to access admin stats -> 403 Forbidden
        citizen_hack_stats = await client.get(
            "/api/v1/hello-sarkar/admin/stats",
            headers=c1_headers,
        )
        assert citizen_hack_stats.status_code == 403

        # 3. Ward Official Ward 4 attempts to access Ward 2 queue -> 403 Forbidden
        ward4_login = await client.post(
            "/api/v1/auth/login",
            json={"email_or_username": "ward4@dhulikhel.gov.np", "password": "WardPass123!"},
        )
        ward4_headers = {"Authorization": f"Bearer {ward4_login.json()['access_token']}"}

        ward_other_queue = await client.get(
            "/api/v1/hello-sarkar/admin/queue?ward_number=2",
            headers=ward4_headers,
        )
        assert ward_other_queue.status_code == 403, (
            f"Ward 4 official must NOT access Ward 2 queue, got {ward_other_queue.status_code}"
        )
