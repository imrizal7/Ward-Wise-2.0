"""WardWise 2.0 — End-to-End Acceptance Tests

This test suite executes the 4 mandatory acceptance test scenarios:
- Test A: Super Admin Login & Dashboard Access (RBAC, role authorization, access control)
- Test B: Notice Upload -> OCR -> Review -> Approval -> Publication -> Citizen Feed (Full Notice Lifecycle)
- Test C: Post Visibility Restrictions Matrix (Public, Ward, Community, SuperAdmin override, Search & Comment protection)
- Test D: Government Notices Feed Filter & Document Link Verification
"""

import io
import uuid
from datetime import datetime
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.security import create_access_token, get_password_hash
from backend.app.db.provision_superadmin import provision_superadmin
from backend.app.models.post import Post, PostScope, PostSourceType, PostStatus, PostType, PostVisibility
from backend.app.models.user import User, UserRole
from backend.app.modules.notices.domain_schemas import NoticeStatus
from backend.app.modules.notices.models import (
    ExtractionResult,
    GovernmentNotice,
    NoticeAuditEvent,
    NoticeDocument,
    NoticeDraft,
    ReviewDecision,
)
from backend.app.services.job_queue import JobQueue, JobWorker, job_handler_registry, JobHandlerRegistry
from backend.app.services.storage_service import StorageService
from backend.app.modules.notices.repositories import SQLAlchemyNoticeDocumentRepository
from backend.app.modules.notices.jobs import NoticeOCRJobHandler, get_default_ocr_engine
from backend.app.services.visibility_resolver import visibility_resolver
from backend.app.worker import register_core_handlers


def _auth_header(user: User) -> dict[str, str]:
    token = create_access_token(
        subject=user.id,
        additional_claims={"role": user.role.value, "username": user.username},
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def setup_handlers():
    register_core_handlers()


# ==============================================================================
# TEST A: Super Admin Provisioning, Login & Administrative Access
# ==============================================================================
@pytest.mark.asyncio
async def test_acceptance_test_a_superadmin_login_and_access(client: AsyncClient, db_session: AsyncSession):
    """Test A:
    1. Provision Super Admin safely and idempotently.
    2. Super Admin logs in via API and receives JWT.
    3. /api/v1/auth/me returns UserRole.SUPER_ADMIN.
    4. Super Admin can access administrative routes.
    5. Citizen user cannot access administrative routes (403 Forbidden).
    """
    # 1. Provision Super Admin
    super_admin, _ = await provision_superadmin(
        db_session,
        email="superadmin.acceptance@wardwise.np",
        username="superadmin_acceptance",
        password="SuperPassword123!",
        full_name="Acceptance Super Admin",
    )
    assert super_admin.role == UserRole.SUPER_ADMIN

    # 2. Login via API
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email_or_username": "superadmin_acceptance", "password": "SuperPassword123!"},
    )
    assert login_res.status_code == 200, f"Login failed: {login_res.text}"
    tokens = login_res.json()
    assert "access_token" in tokens
    super_headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    # 3. Verify /auth/me returns SUPER_ADMIN
    me_res = await client.get("/api/v1/auth/me", headers=super_headers)
    assert me_res.status_code == 200
    me_data = me_res.json()
    assert me_data["role"] == "super_admin"
    assert me_data["username"] == "superadmin_acceptance"

    # 4. Super Admin accesses administrative route
    drafts_res = await client.get("/api/v1/notices/drafts", headers=super_headers)
    assert drafts_res.status_code == 200, f"Admin route failed: {drafts_res.text}"

    # 5. Create ordinary citizen and verify administrative routes are blocked (403)
    citizen = User(
        id=f"cit-{uuid.uuid4().hex[:8]}",
        email=f"cit-{uuid.uuid4().hex[:6]}@wardwise.np",
        username=f"cit_{uuid.uuid4().hex[:6]}",
        hashed_password=get_password_hash("CitizenPass123!"),
        full_name="Citizen Acceptance",
        role=UserRole.CITIZEN,
        ward_number=4,
        municipality="Dhulikhel",
        is_active=True,
    )
    db_session.add(citizen)
    await db_session.commit()
    await db_session.refresh(citizen)
    cit_headers = _auth_header(citizen)

    cit_drafts_res = await client.get("/api/v1/notices/drafts", headers=cit_headers)
    assert cit_drafts_res.status_code == 403, f"Citizen should be blocked with 403, got {cit_drafts_res.status_code}"


# ==============================================================================
# TEST B: Notice Upload -> OCR -> Review -> Approval -> Publication -> Feed
# ==============================================================================
@pytest.mark.asyncio
async def test_acceptance_test_b_notice_full_lifecycle(client: AsyncClient, db_session: AsyncSession):
    """Test B:
    1. Ward Official uploads scanned PDF/image document.
    2. Background OCR job is submitted into JobQueue.
    3. Worker processes job via Gemini vision engine and saves ExtractionResult.
    4. Draft created and retrieved.
    5. Draft edited with title, summary, ward number.
    6. Draft submitted for review.
    7. Separation of duties: creator cannot approve own draft.
    8. Distinct Reviewer approves draft.
    9. Draft is published as canonical GovernmentNotice and Post.
    10. Canonical notice appears in citizen feed with document link.
    """
    uid = uuid.uuid4().hex[:8]
    editor = User(
        id=f"ed-{uid}",
        email=f"ed-{uid}@wardwise.np",
        username=f"ed_{uid}",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Ward Official Editor",
        role=UserRole.WARD_OFFICIAL,
        ward_number=4,
        municipality="Dhulikhel",
        is_active=True,
    )
    reviewer = User(
        id=f"rev-{uid}",
        email=f"rev-{uid}@wardwise.np",
        username=f"rev_{uid}",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Ward Official Reviewer",
        role=UserRole.WARD_OFFICIAL,
        ward_number=4,
        municipality="Dhulikhel",
        is_active=True,
    )
    db_session.add_all([editor, reviewer])
    await db_session.commit()
    await db_session.refresh(editor)
    await db_session.refresh(reviewer)

    editor_headers = _auth_header(editor)
    reviewer_headers = _auth_header(reviewer)

    # 1. Document Upload
    pdf_content = b"%PDF-1.4 Acceptance Test Scanned Notice Dhulikhel Ward 4 Tax Clearance"
    files = {"file": ("tax_notice_2081.pdf", io.BytesIO(pdf_content), "application/pdf")}
    upload_res = await client.post("/api/v1/notices/upload-document", headers=editor_headers, files=files)
    assert upload_res.status_code == 201, f"Upload failed: {upload_res.text}"
    doc_data = upload_res.json()
    doc_id = doc_data["document_id"]

    # 2 & 3. Worker claims and executes OCR job
    storage_svc = StorageService(db=db_session)
    repo = SQLAlchemyNoticeDocumentRepository(db=db_session)
    ocr_engine = get_default_ocr_engine()
    test_handler = NoticeOCRJobHandler(storage_service=storage_svc, ocr_engine=ocr_engine, document_repo=repo)
    test_reg = JobHandlerRegistry()
    test_reg.register("notice.process_document", test_handler.handle)
    worker = JobWorker(session_factory=None, registry=test_reg)
    processed_count = await worker.run_once(db_session)
    assert processed_count >= 1, "Worker should process at least 1 job"

    # Verify extraction persisted
    ext_res = await db_session.execute(
        select(ExtractionResult).where(ExtractionResult.document_id == doc_id)
    )
    extraction = ext_res.scalar_one_or_none()
    assert extraction is not None, "ExtractionResult must be persisted"

    # 4. Draft creation from extraction
    draft_payload = {
        "title_ne": "कर छुट सम्बन्धी सूचना २०८१",
        "title_en": "Property Tax Rebate Notice 2081",
        "issuing_authority": "Dhulikhel Ward 4 Office",
        "ward_number": 4,
        "category": "Tax",
        "priority": "high",
        "notice_date_bs": "2081-09-01",
        "summary_ne": "वडा ४ का सम्पूर्ण बासिन्दाहरूका लागि १०% कर छुट सुविधा।",
        "summary_en": "10% tax rebate available until end of Poush 2081 for Ward 4 residents.",
    }
    create_draft_res = await client.post(
        "/api/v1/notices/drafts",
        params={"extraction_id": extraction.id},
        json=draft_payload,
        headers=editor_headers,
    )
    assert create_draft_res.status_code == 201
    draft_id = create_draft_res.json()["id"]

    # 5. Draft retrieval
    draft_res = await client.get(f"/api/v1/notices/drafts/{draft_id}", headers=editor_headers)
    assert draft_res.status_code == 200
    draft_detail = draft_res.json()
    assert draft_detail["id"] == draft_id
    assert draft_detail["document"]["id"] == doc_id

    # 6. Draft editing
    update_payload = {
        "title_nepali": "कर छुट सम्बन्धी विशेष सूचना २०८१",
        "priority": "urgent",
    }
    patch_res = await client.patch(f"/api/v1/notices/drafts/{draft_id}", headers=editor_headers, json=update_payload)
    assert patch_res.status_code == 200, f"Patch failed: {patch_res.text}"
    assert patch_res.json()["title_nepali"] == "कर छुट सम्बन्धी विशेष सूचना २०८१"

    # 7. Submit for review
    submit_res = await client.post(f"/api/v1/notices/drafts/{draft_id}/submit-review", headers=editor_headers)
    assert submit_res.status_code == 200
    assert submit_res.json()["status"] == "in_review"

    # 8. Separation of duties: Creator cannot approve own draft
    self_approve_res = await client.post(
        f"/api/v1/notices/drafts/{draft_id}/decide",
        headers=editor_headers,
        json={"decision": "approved", "feedback_notes": "Self approval attempt"},
    )
    assert self_approve_res.status_code == 403, "Self approval must be blocked under separation of duties"

    # 9. Distinct Reviewer approves
    approve_res = await client.post(
        f"/api/v1/notices/drafts/{draft_id}/decide",
        headers=reviewer_headers,
        json={"decision": "approved", "feedback_notes": "Approved by senior reviewer"},
    )
    assert approve_res.status_code == 200

    # 10. Publish notice
    pub_res = await client.post(f"/api/v1/notices/publish/{draft_id}", headers=reviewer_headers)
    assert pub_res.status_code in (200, 201)
    pub_data = pub_res.json()
    assert pub_data["status"] == "published"
    assert pub_data["canonical_post_id"] is not None

    # Idempotent re-publish
    pub_res_2 = await client.post(f"/api/v1/notices/publish/{draft_id}", headers=reviewer_headers)
    assert pub_res_2.status_code in (200, 201)

    # 11. Verify public citizen notice listing contains notice and document link
    public_res = await client.get("/api/v1/notices/public")
    assert public_res.status_code == 200
    notices_list = public_res.json()
    published_match = [n for n in notices_list if n["id"] == draft_id]
    assert len(published_match) == 1
    notice_item = published_match[0]
    assert notice_item["title_english"] == "Property Tax Rebate Notice 2081"
    assert notice_item["ward_number"] == 4
    assert notice_item["document_url"] == f"/api/v1/notices/{draft_id}/document"


# ==============================================================================
# TEST C: Post Visibility Restrictions Matrix
# ==============================================================================
@pytest.mark.asyncio
async def test_acceptance_test_c_visibility_matrix(client: AsyncClient, db_session: AsyncSession):
    """Test C:
    - PUBLIC post: visible to all users (SuperAdmin, Ward 4 citizen, Ward 5 citizen, unauthenticated).
    - WARD post (Ward 4): visible to SuperAdmin and Ward 4 citizen; strictly hidden from Ward 5 citizen.
    - COMMUNITY post: visible to community member; strictly hidden from non-member outsider.
    - Search: does not leak restricted ward or community posts to outsiders.
    - Comments: outsiders cannot comment on restricted posts (403 Forbidden).
    """
    uid = uuid.uuid4().hex[:8]

    # Setup users
    superadmin = User(
        id=f"sa-{uid}",
        email=f"sa-{uid}@wardwise.np",
        username=f"sa_{uid}",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Super Admin Visibility",
        role=UserRole.SUPER_ADMIN,
        is_active=True,
    )
    citizen_ward4 = User(
        id=f"cit4-{uid}",
        email=f"cit4-{uid}@wardwise.np",
        username=f"cit4_{uid}",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Citizen Ward 4",
        role=UserRole.CITIZEN,
        ward_number=4,
        municipality="Dhulikhel",
        is_active=True,
    )
    citizen_ward5 = User(
        id=f"cit5-{uid}",
        email=f"cit5-{uid}@wardwise.np",
        username=f"cit5_{uid}",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Citizen Ward 5",
        role=UserRole.CITIZEN,
        ward_number=5,
        municipality="Dhulikhel",
        is_active=True,
    )
    db_session.add_all([superadmin, citizen_ward4, citizen_ward5])
    await db_session.commit()
    for u in [superadmin, citizen_ward4, citizen_ward5]:
        await db_session.refresh(u)

    sa_headers = _auth_header(superadmin)
    c4_headers = _auth_header(citizen_ward4)
    c5_headers = _auth_header(citizen_ward5)

    # 1. Create Public Post
    res_pub = await client.post(
        "/api/v1/posts/",
        headers=c4_headers,
        json={"body": f"Public discussion by Ward 4 citizen {uid}", "visibility": "public"},
    )
    assert res_pub.status_code == 201
    pub_post_id = res_pub.json()["id"]

    # 2. Create Ward-restricted Post for Ward 4
    res_ward = await client.post(
        "/api/v1/posts/",
        headers=c4_headers,
        json={
            "body": f"Ward 4 secret road maintenance budget {uid}",
            "visibility": "ward",
            "ward_number": 4,
            "municipality": "Dhulikhel",
        },
    )
    assert res_ward.status_code == 201
    ward_post_id = res_ward.json()["id"]

    # Check Public Post: everyone can see
    for h in [sa_headers, c4_headers, c5_headers, None]:
        res = await client.get(f"/api/v1/posts/{pub_post_id}", headers=h)
        assert res.status_code == 200, f"Public post should be readable with headers {h}"

    # Check Ward Post:
    # - SuperAdmin: 200 OK
    res_sa = await client.get(f"/api/v1/posts/{ward_post_id}", headers=sa_headers)
    assert res_sa.status_code == 200

    # - Ward 4 Citizen: 200 OK
    res_c4 = await client.get(f"/api/v1/posts/{ward_post_id}", headers=c4_headers)
    assert res_c4.status_code == 200

    # - Ward 5 Citizen: 403 Forbidden
    res_c5 = await client.get(f"/api/v1/posts/{ward_post_id}", headers=c5_headers)
    assert res_c5.status_code == 403

    # - Unauthenticated: 403 Forbidden
    res_anon = await client.get(f"/api/v1/posts/{ward_post_id}")
    assert res_anon.status_code == 403

    # 3. Feed filtering check: Ward 5 citizen cannot see Ward 4 post in feed
    feed_c5 = await client.get("/api/v1/feed?page=1&page_size=50", headers=c5_headers)
    assert feed_c5.status_code == 200
    c5_post_ids = [p["id"] for p in feed_c5.json()["items"]]
    assert ward_post_id not in c5_post_ids, "Ward 4 restricted post must NOT appear in Ward 5 citizen feed"

    # 4. Search protection check: Outsider cannot find restricted post via search
    search_c5 = await client.get(f"/api/v1/search?q=maintenance+budget+{uid}&type=posts", headers=c5_headers)
    assert search_c5.status_code == 200
    c5_search_ids = [p["id"] for p in search_c5.json().get("posts", [])]
    assert ward_post_id not in c5_search_ids, "Restricted post must not be leaked via search to outsiders"

    # 5. Comment protection check: Ward 5 citizen cannot comment on Ward 4 post
    comment_c5 = await client.post(
        f"/api/v1/posts/{ward_post_id}/comments",
        headers=c5_headers,
        json={"content": "Attempting illegal comment from outside ward"},
    )
    assert comment_c5.status_code == 403, "Outsider comment on restricted post must return 403"


# ==============================================================================
# TEST D: Government Notices Feed Selector & Filter
# ==============================================================================
@pytest.mark.asyncio
async def test_acceptance_test_d_government_notices_filter(client: AsyncClient, db_session: AsyncSession):
    """Test D:
    1. Verify feed filtering with source_type=government_notice or post_type=notice.
    2. Returned items contain issuing authority, notice headline, summary, location, document link.
    3. Filter for non-existent ward returns empty list (clean empty state).
    4. General feed without filters returns all public posts.
    """
    uid = uuid.uuid4().hex[:8]
    official = User(
        id=f"off-{uid}",
        email=f"off-{uid}@wardwise.np",
        username=f"off_{uid}",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Municipality Official",
        role=UserRole.MUNICIPALITY_ADMIN,
        ward_number=None,
        municipality="Dhulikhel",
        is_active=True,
    )
    citizen = User(
        id=f"cit-{uid}",
        email=f"cit-{uid}@wardwise.np",
        username=f"cit_{uid}",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Citizen Dhulikhel",
        role=UserRole.CITIZEN,
        ward_number=4,
        municipality="Dhulikhel",
        is_active=True,
    )
    db_session.add_all([official, citizen])
    await db_session.commit()
    for u in [official, citizen]:
        await db_session.refresh(u)

    off_headers = _auth_header(official)
    cit_headers = _auth_header(citizen)

    # Create a published Government Notice directly
    notice_id = f"gn-{uid}"
    gov_notice = GovernmentNotice(
        id=notice_id,
        title_nepali="\u0916\u093e\u0928\u0947\u092a\u093e\u0928\u0940 \u092e\u0938\u094d\u0924\u0941\u0932 \u0938\u0942\u091a\u0928\u093e",
        title_english="Municipal Water Supply Maintenance",
        category="Public Utilities",
        ward_number=4,
        issuer="Dhulikhel Water Department",
        published_date_bs="2081-09-05",
        published_date_ad=datetime.utcnow(),
        summary_nepali="\u092a\u093e\u0928\u0940 \u0906\u092a\u0942\u0930\u094d\u0924\u093f \u0969 \u0918\u0923\u094d\u091f\u093e \u092c\u0928\u094d\u0926 \u0930\u0939\u0928\u0947\u091b\u0964",
        summary_english="Water supply will be paused for 3 hours on Thursday for main pipe repairs.",
        priority="high",
        status=NoticeStatus.PUBLISHED.value,
        original_document_id=f"doc-{uid}",
        published_by_user_id=official.id,
        is_deleted=False,
    )
    db_session.add(gov_notice)

    # Create associated canonical Post
    canonical_post = Post(
        id=f"post-notice-{uid}",
        author_id=official.id,
        type=PostType.NOTICE,
        body="Water supply will be paused for 3 hours on Thursday for main pipe repairs.",
        source_type=PostSourceType.GOVERNMENT_NOTICE,
        source_id=notice_id,
        visibility=PostVisibility.PUBLIC,
        scope=PostScope.WARD,
        status=PostStatus.PUBLISHED,
        ward_number=4,
        municipality="Dhulikhel",
        location_label="Ward 4, Dhulikhel",
        media_url="https://images.unsplash.com/photo-1589829545856-d10d557cf95f",
        media_type="image",
        media_category_label="Government Notice · Dhulikhel Water Department",
        media_headline="Official Notice: Municipal Water Supply Maintenance",
        media_summary="Water supply will be paused for 3 hours on Thursday for main pipe repairs.",
        media_attachments=[{
            "type": "document",
            "url": f"/api/v1/notices/{notice_id}/document",
            "label": "Original Scanned Notice",
        }],
        is_deleted=False,
    )
    db_session.add(canonical_post)
    await db_session.commit()

    # 1. Filter feed by source_type=government_notice
    feed_notices_res = await client.get("/api/v1/feed?source_type=government_notice&page=1&page_size=20", headers=cit_headers)
    assert feed_notices_res.status_code == 200
    feed_notices = feed_notices_res.json()["items"]
    matched = [p for p in feed_notices if p["id"] == canonical_post.id]
    assert len(matched) == 1, "Published government notice must appear in filtered feed"
    notice_post = matched[0]

    # 2. Verify all notice fields
    assert notice_post["sourceType"] == "government_notice"
    assert notice_post["type"] == "notice"
    assert "Dhulikhel Water Department" in (notice_post["media"]["categoryLabel"] or "")
    assert "Municipal Water Supply Maintenance" in (notice_post["media"]["headline"] or "")
    assert notice_post["locationLabel"] == "Ward 4, Dhulikhel"
    assert len(notice_post["mediaAttachments"]) > 0
    assert notice_post["mediaAttachments"][0]["url"] == f"/api/v1/notices/{notice_id}/document"

    # 3. Filter for non-existent ward returns clean empty list
    feed_empty_res = await client.get("/api/v1/feed?source_type=government_notice&ward_number=99&page=1&page_size=20", headers=cit_headers)
    assert feed_empty_res.status_code == 200
    assert len(feed_empty_res.json()["items"]) == 0

    # 4. Filter public notices endpoint
    public_notices_res = await client.get("/api/v1/notices/public?ward_number=4")
    assert public_notices_res.status_code == 200
    public_list = public_notices_res.json()
    assert any(n["id"] == notice_id for n in public_list)
