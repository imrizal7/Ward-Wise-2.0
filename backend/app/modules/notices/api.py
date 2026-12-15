# backend/app/modules/notices/api.py
"""Government Notice Domain API Routers (DRAFT / UNREGISTERED).

IMPORTANT:
Per architecture contract, this router is exported as `router` from this module,
but MUST REMAIN UNREGISTERED in backend.app.api.v1.api.py until Person 1
performs central router integration in Phase 6 / Integration Support.
"""

import math
import logging
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, File, Header, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

import backend.app.models.registry  # noqa: F401

logger = logging.getLogger("wardwise.notices.api")

from backend.app.core.background import background_jobs
from backend.app.core.dependencies import get_current_user, require_role
from backend.app.core.events import event_bus
from backend.app.core.storage import StorageService
from backend.app.db.session import get_db
from backend.app.models.user import User, UserRole
from backend.app.modules.notices.domain_schemas import NoticeMetadata
from backend.app.modules.notices.models import (
    ExtractionResult,
    GovernmentNotice,
    HelloSarkarGrievance,
    NoticeAuditEvent,
    NoticeDocument,
    NoticeDraft,
    PublicationRecord,
    ReviewDecision,
)
from backend.app.modules.notices.schemas import (
    GovernmentNoticeResponse,
    NoticeAuditEventResponse,
    NoticeDocumentUploadResponse,
    NoticeDraftDetailResponse,
    NoticeDraftListResponse,
    NoticeDraftSummaryResponse,
    NoticeDraftUpdate,
    NoticeExtractionStartResponse,
    NoticeReviewRequest,
    NoticeReviewResponse,
)
from backend.app.modules.notices.service import notice_service
from backend.app.services.post_service import PostService

router = APIRouter(tags=["Government Notices"])

storage_service = StorageService()
post_service = PostService()


def _dummy_ocr_task(document_id: str) -> None:
    """Placeholder OCR task for background worker invocation."""
    pass


# ------------------------------------------------------------------------------
# 1. Document Upload (notice_editor)
# ------------------------------------------------------------------------------
@router.post(
    "/upload-document",
    response_model=NoticeDocumentUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload scanned notice document",
)
async def upload_notice_document(
    file: UploadFile = File(...),
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
    x_request_id: Optional[str] = Header(None),
) -> NoticeDocumentUploadResponse:
    doc = await notice_service.attach_document(
        db=db,
        file=file,
        actor=current_user,
        storage_service=storage_service,
        request_id=x_request_id,
    )
    # Standardize OCR processing on persistent JobQueue
    from backend.app.services.job_queue import JobQueue

    q = JobQueue(db)
    await q.enqueue(
        "notice.process_document",
        {"notice_document_id": doc.id, "version": 1},
        idempotency_key=f"ocr-{doc.id}-v1",
        request_id=x_request_id,
    )
    await db.commit()
    return NoticeDocumentUploadResponse(
        document_id=doc.id,
        filename=doc.filename,
        storage_path=doc.storage_path,
        mime_type=doc.mime_type,
        file_size_bytes=doc.file_size_bytes,
        checksum_sha256=doc.checksum_sha256,
        uploaded_at=doc.created_at,
    )


# ------------------------------------------------------------------------------
# 2. Start Processing / OCR Job (notice_editor)
# ------------------------------------------------------------------------------
@router.post(
    "/{document_id}/process-ocr",
    response_model=NoticeExtractionStartResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Trigger OCR processing on document and stage notice draft",
)
async def process_ocr(
    document_id: str,
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
    x_request_id: Optional[str] = Header(None),
) -> NoticeExtractionStartResponse:
    import os
    from datetime import datetime, timezone
    from backend.app.core.exceptions import NotFoundException
    from backend.app.models.job_record import JobRecord, JobStatus
    from backend.app.modules.notices.jobs import (
        NoticeOCRJobHandler,
        get_default_ocr_engine,
        register_notice_jobs_and_policies,
    )
    from backend.app.modules.notices.repositories import SQLAlchemyNoticeDocumentRepository
    from backend.app.services.job_queue import JobQueue
    from backend.app.services.storage_service import StorageService as FileStorageService

    res = await db.execute(
        select(NoticeDocument).where(NoticeDocument.id == document_id, NoticeDocument.is_deleted == False)
    )
    doc = res.scalar_one_or_none()
    if not doc:
        raise NotFoundException("NoticeDocument not found")

    q = JobQueue(db)
    job_id = await q.enqueue(
        "notice.process_document",
        {"notice_document_id": doc.id, "version": 1},
        idempotency_key=f"ocr-{doc.id}-v1",
        request_id=x_request_id,
    )

    register_notice_jobs_and_policies()
    file_storage = FileStorageService(db=db)
    repo = SQLAlchemyNoticeDocumentRepository(db=db)
    handler = NoticeOCRJobHandler(
        storage_service=file_storage,
        ocr_engine=get_default_ocr_engine(),
        document_repo=repo,
    )

    extraction_id: Optional[str] = None
    draft_id: Optional[str] = None
    job_status = "processing"

    try:
        ocr_res = await handler.handle({"notice_document_id": doc.id, "version": 1})
        extraction_id = ocr_res.get("extraction_id")
        job_status = "completed"

        job_row_res = await db.execute(select(JobRecord).where(JobRecord.id == job_id))
        job_row = job_row_res.scalar_one_or_none()
        if job_row is not None:
            job_row.status = JobStatus.COMPLETED
            job_row.completed_at = datetime.now(timezone.utc)

        if extraction_id:
            existing_draft_res = await db.execute(
                select(NoticeDraft).where(NoticeDraft.extraction_id == extraction_id)
            )
            existing_draft = existing_draft_res.scalar_one_or_none()
            if existing_draft is not None:
                draft_id = existing_draft.id
            else:
                from backend.app.modules.notices.intelligence import (
                    NOT_SPECIFIED,
                    extract_notice_intelligence_async,
                )

                ext_res = await db.execute(
                    select(ExtractionResult).where(ExtractionResult.id == extraction_id)
                )
                ext_row = ext_res.scalar_one_or_none()
                raw_text = (ext_row.raw_ocr_text or "").strip() if ext_row else ""
                default_issuer = (
                    f"{current_user.municipality or 'Dhulikhel'} Ward {current_user.ward_number} Office"
                    if current_user.ward_number is not None
                    else f"{current_user.municipality or 'Dhulikhel'} Municipality"
                )

                intel = await extract_notice_intelligence_async(
                    raw_text=raw_text,
                    filename=doc.filename,
                    fallback_ward=current_user.ward_number,
                    fallback_issuer=default_issuer,
                )

                if ext_row is not None:
                    existing_fields = dict(ext_row.extracted_fields or {})
                    existing_fields["structured_fields"] = intel.to_dict()
                    ext_row.extracted_fields = existing_fields

                    # Harmonize warnings
                    merged_warnings = list(ext_row.extraction_warnings or [])
                    for w in intel.warnings:
                        if w not in merged_warnings:
                            merged_warnings.append(w)
                    ext_row.extraction_warnings = merged_warnings

                draft = NoticeDraft(
                    extraction_id=extraction_id,
                    title_nepali=intel.title_nepali,
                    title_english=intel.title_english,
                    category=intel.category,
                    ward_number=intel.ward if intel.ward is not None else current_user.ward_number,
                    issuer=intel.who if intel.who != NOT_SPECIFIED else default_issuer[:255],
                    published_date_bs=intel.published_date_bs,
                    summary_nepali=intel.title_nepali,
                    summary_english=intel.description,
                    priority=intel.priority,
                    status="drafted",
                    created_by_user_id=current_user.id,
                )
                db.add(draft)
                await db.flush()
                db.add(
                    NoticeAuditEvent(
                        notice_id=draft.id,
                        actor_id=current_user.id,
                        from_status="extracted",
                        to_status="drafted",
                        reason="Auto-staged notice draft from OCR extraction",
                        request_id=x_request_id,
                        extra_metadata={"document_id": doc.id, "extraction_id": extraction_id},
                    )
                )
                draft_id = draft.id
    except Exception as e:
        logger.exception(f"OCR processing failed for doc {doc.id}: {e}")
        job_status = "failed"
        job_row_res = await db.execute(select(JobRecord).where(JobRecord.id == job_id))
        job_row = job_row_res.scalar_one_or_none()
        if job_row is not None:
            job_row.status = JobStatus.FAILED
            job_row.last_error = str(e)[:500]

    await db.commit()
    return NoticeExtractionStartResponse(
        job_id=job_id,
        document_id=doc.id,
        status=job_status,
        extraction_id=extraction_id,
        draft_id=draft_id,
    )


# ------------------------------------------------------------------------------
# 3. Create Draft (notice_editor)
# ------------------------------------------------------------------------------
@router.post(
    "/drafts",
    status_code=status.HTTP_201_CREATED,
    summary="Create working notice draft",
)
async def create_draft(
    metadata: NoticeMetadata,
    extraction_id: Optional[str] = Query(None),
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
    x_request_id: Optional[str] = Header(None),
) -> Dict[str, Any]:
    draft = await notice_service.create_draft(
        db=db,
        actor=current_user,
        metadata=metadata,
        extraction_id=extraction_id,
        request_id=x_request_id,
    )
    await db.commit()
    return {
        "id": draft.id,
        "title_nepali": draft.title_nepali,
        "status": draft.status,
        "created_by_user_id": draft.created_by_user_id,
    }


# ------------------------------------------------------------------------------
# 3b. List Drafts (Administrative with Ward Scope & Status Filter)
# ------------------------------------------------------------------------------
@router.get(
    "/drafts",
    response_model=NoticeDraftListResponse,
    status_code=status.HTTP_200_OK,
    summary="List notice drafts with administrative filtering and pagination",
)
async def list_notice_drafts(
    status: Optional[str] = Query(None, description="Filter by draft status (e.g. drafted, in_review, approved, rejected)"),
    ward_number: Optional[int] = Query(None, description="Filter by ward number"),
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(20, ge=1, le=100, description="Items per page"),
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> NoticeDraftListResponse:
    items, total = await notice_service.list_drafts(
        db=db,
        actor=current_user,
        status=status,
        ward_number=ward_number,
        page=page,
        limit=limit,
    )
    pages = math.ceil(total / limit) if total > 0 else 1
    return NoticeDraftListResponse(
        items=[NoticeDraftSummaryResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        limit=limit,
        pages=pages,
    )


# ------------------------------------------------------------------------------
# 3c. Retrieve Draft Details
# ------------------------------------------------------------------------------
@router.get(
    "/drafts/{draft_id}",
    response_model=NoticeDraftDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve full notice draft details with document, extraction, and reviews",
)
async def get_notice_draft(
    draft_id: str,
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> NoticeDraftDetailResponse:
    draft_data = await notice_service.get_draft(
        db=db,
        draft_id=draft_id,
        actor=current_user,
    )
    return NoticeDraftDetailResponse.model_validate(draft_data)


# ------------------------------------------------------------------------------
# 3d. Update Draft
# ------------------------------------------------------------------------------
@router.patch(
    "/drafts/{draft_id}",
    response_model=NoticeDraftDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Update editable draft fields while preserving documents and recording audit events",
)
async def update_notice_draft(
    draft_id: str,
    payload: NoticeDraftUpdate,
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
    x_request_id: Optional[str] = Header(None),
) -> NoticeDraftDetailResponse:
    updated_draft = await notice_service.update_draft(
        db=db,
        draft_id=draft_id,
        actor=current_user,
        payload=payload,
        request_id=x_request_id,
    )
    await db.commit()
    return NoticeDraftDetailResponse.model_validate(updated_draft)


# ------------------------------------------------------------------------------
# 4. Submit for Review (notice_editor)
# ------------------------------------------------------------------------------
@router.post(
    "/drafts/{draft_id}/submit-review",
    status_code=status.HTTP_200_OK,
    summary="Submit notice draft for editorial review",
)
async def submit_draft_for_review(
    draft_id: str,
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
    x_request_id: Optional[str] = Header(None),
) -> Dict[str, Any]:
    draft = await notice_service.submit_for_review(
        db=db,
        draft_id=draft_id,
        actor=current_user,
        event_bus=event_bus,
        request_id=x_request_id,
    )
    await db.commit()
    return {"id": draft.id, "status": draft.status}


# ------------------------------------------------------------------------------
# 5. Editorial Decision: Approve / Reject (notice_reviewer + Separation of Duties)
# ------------------------------------------------------------------------------
@router.post(
    "/drafts/{draft_id}/decide",
    response_model=NoticeReviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Review decision on staged notice draft",
)
async def review_draft_decision(
    draft_id: str,
    payload: NoticeReviewRequest,
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
    x_request_id: Optional[str] = Header(None),
) -> NoticeReviewResponse:
    review = await notice_service.review_decision(
        db=db,
        draft_id=draft_id,
        reviewer=current_user,
        decision=payload.decision,
        event_bus=event_bus,
        notes=payload.feedback_notes,
        request_id=x_request_id,
    )
    await db.commit()
    return NoticeReviewResponse(
        id=review.id,
        draft_id=review.draft_id,
        reviewer_user_id=review.reviewer_user_id,
        decision=review.decision,
        feedback_notes=review.feedback_notes,
        reviewed_at=review.reviewed_at,
    )


# ------------------------------------------------------------------------------
# 6. Publish (notice_publisher)
# ------------------------------------------------------------------------------
@router.post(
    "/publish/{draft_id}",
    response_model=GovernmentNoticeResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Publish approved notice to canonical feed (idempotent)",
)
async def publish_notice(
    draft_id: str,
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
    x_request_id: Optional[str] = Header(None),
) -> GovernmentNoticeResponse:
    notice = await notice_service.publish(
        db=db,
        draft_id=draft_id,
        publisher=current_user,
        post_service=post_service,
        event_bus=event_bus,
        request_id=x_request_id,
    )
    await db.commit()
    return GovernmentNoticeResponse.model_validate(notice)


# ------------------------------------------------------------------------------
# 7. Archive (notice_publisher)
# ------------------------------------------------------------------------------
@router.post(
    "/{notice_id}/archive",
    response_model=GovernmentNoticeResponse,
    status_code=status.HTTP_200_OK,
    summary="Archive an active published notice",
)
async def archive_published_notice(
    notice_id: str,
    reason: Optional[str] = Query(None),
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
    x_request_id: Optional[str] = Header(None),
) -> GovernmentNoticeResponse:
    notice = await notice_service.archive(
        db=db,
        notice_id=notice_id,
        actor=current_user,
        reason=reason,
        request_id=x_request_id,
    )
    await db.commit()
    return GovernmentNoticeResponse.model_validate(notice)


# ------------------------------------------------------------------------------
# 8. Audit Trail Query
# ------------------------------------------------------------------------------
@router.get(
    "/{notice_id}/audit-trail",
    response_model=List[NoticeAuditEventResponse],
    status_code=status.HTTP_200_OK,
    summary="Retrieve audit trail for a notice",
)
async def get_notice_audit_trail(
    notice_id: str,
    current_user: User = Depends(require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> List[NoticeAuditEventResponse]:
    trail = await notice_service.get_audit_trail(db=db, notice_id=notice_id)
    return [NoticeAuditEventResponse.model_validate(a) for a in trail]


# =============================================================================
# Phase 7: Notice Discovery, Document Access, Extraction, Reprocess & Archive
# =============================================================================


@router.get(
    "",
    response_model=List[GovernmentNoticeResponse],
    status_code=status.HTTP_200_OK,
    summary="List published government notices with optional ward and authority filters",
)
async def list_notices(
    status: Optional[str] = None,
    ward_number: Optional[int] = None,
    authority: Optional[str] = None,
    limit: int = 20,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
) -> List[GovernmentNoticeResponse]:
    """List published government notices with optional ward and authority filters."""
    from sqlalchemy import select
    from backend.app.modules.notices.models import GovernmentNotice

    # Public listing must only return published notices; ignore any non-published status filter.
    stmt = (
        select(GovernmentNotice)
        .where(GovernmentNotice.is_deleted == False)
        .where(GovernmentNotice.status == "published")
    )
    if ward_number is not None:
        stmt = stmt.where(GovernmentNotice.ward_number == ward_number)
    if authority:
        stmt = stmt.where(GovernmentNotice.issuer.ilike(f"%{authority}%"))

    stmt = stmt.order_by(GovernmentNotice.created_at.desc()).limit(limit).offset(offset)
    res = await db.execute(stmt)
    return [GovernmentNoticeResponse.model_validate(n) for n in res.scalars().all()]


@router.get(
    "/{notice_id}",
    response_model=GovernmentNoticeResponse,
    status_code=status.HTTP_200_OK,
    summary="Get a single government notice by ID",
)
async def get_notice(
    notice_id: str,
    db: AsyncSession = Depends(get_db),
) -> GovernmentNoticeResponse:
    """Get a single government notice by ID."""
    from sqlalchemy import select
    from backend.app.core.exceptions import NotFoundException
    from backend.app.modules.notices.models import GovernmentNotice, NoticeDocument

    res = await db.execute(
        select(GovernmentNotice).where(GovernmentNotice.id == notice_id, GovernmentNotice.is_deleted == False)
    )
    notice = res.scalar_one_or_none()
    if not notice:
        raise NotFoundException("Notice not found")
    resp = GovernmentNoticeResponse.model_validate(notice)
    if notice.original_document_id:
        doc_res = await db.execute(select(NoticeDocument).where(NoticeDocument.id == notice.original_document_id))
        doc = doc_res.scalar_one_or_none()
        if doc and doc.storage_path:
            url = doc.storage_path if (doc.storage_path.startswith("/") or doc.storage_path.startswith("http")) else f"/{doc.storage_path}"
            resp.document_url = url
            resp.document_filename = doc.filename
    return resp


@router.get("/{notice_id}/document")
async def get_notice_document(
    notice_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return authorized signed URL for the immutable original notice document."""
    from sqlalchemy import select
    from backend.app.core.exceptions import ForbiddenException, NotFoundException
    from backend.app.modules.notices.jobs import notice_document_auth_check
    from backend.app.modules.notices.models import GovernmentNotice, NoticeDocument
    from backend.app.services.storage_service import StorageService

    if not await notice_document_auth_check(current_user):
        raise ForbiddenException("Not authorized to access notice source documents")

    res = await db.execute(select(GovernmentNotice).where(GovernmentNotice.id == notice_id))
    notice = res.scalar_one_or_none()
    if not notice or not notice.original_document_id:
        raise NotFoundException("Notice document not found")

    doc_res = await db.execute(select(NoticeDocument).where(NoticeDocument.id == notice.original_document_id))
    doc = doc_res.scalar_one_or_none()
    if not doc:
        raise NotFoundException("Notice document record not found")

    storage = StorageService(db=db)
    return {
        "document_id": doc.id,
        "sha256": doc.checksum_sha256,
        "mime_type": doc.mime_type,
        "signed_url": storage.signed_url(doc.storage_path, expiry_seconds=300),
    }


@router.get("/{notice_id}/extraction")
async def get_notice_extraction(
    notice_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(
        require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)
    ),
):
    """Get latest extraction result (text per page, fields, confidence, warnings)."""
    from sqlalchemy import select
    from backend.app.core.exceptions import NotFoundException
    from backend.app.modules.notices.models import ExtractionResult, GovernmentNotice

    res = await db.execute(select(GovernmentNotice).where(GovernmentNotice.id == notice_id))
    notice = res.scalar_one_or_none()
    if not notice or not notice.original_document_id:
        raise NotFoundException("Notice not found")

    ext_res = await db.execute(
        select(ExtractionResult)
        .where(ExtractionResult.document_id == notice.original_document_id)
        .order_by(ExtractionResult.created_at.desc())
        .limit(1)
    )
    ext = ext_res.scalar_one_or_none()
    if not ext:
        raise NotFoundException("No extraction result available yet")
    return ext


@router.post("/{notice_id}/reprocess")
async def reprocess_notice_document(
    notice_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Re-enqueue OCR extraction for a new version without mutating the original document."""
    from sqlalchemy import select
    from backend.app.core.exceptions import ForbiddenException, NotFoundException
    from backend.app.modules.notices.jobs import notice_document_auth_check
    from backend.app.modules.notices.models import GovernmentNotice
    from backend.app.services.job_queue import JobQueue

    if not await notice_document_auth_check(current_user):
        raise ForbiddenException("Not authorized to reprocess notice documents")

    res = await db.execute(select(GovernmentNotice).where(GovernmentNotice.id == notice_id))
    notice = res.scalar_one_or_none()
    if not notice or not notice.original_document_id:
        raise NotFoundException("Notice or source document not found")

    q = JobQueue(db)
    job_id = await q.enqueue(
        "notice.process_document",
        {"notice_document_id": notice.original_document_id, "version": 2},
    )
    return {"status": "queued", "job_id": job_id, "notice_id": notice_id}


@router.delete("/{notice_id}")
async def archive_notice(
    notice_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Soft-archive a government notice."""
    from sqlalchemy import select
    from backend.app.core.exceptions import ForbiddenException, NotFoundException
    from backend.app.modules.notices.jobs import notice_document_auth_check
    from backend.app.modules.notices.models import GovernmentNotice

    if not await notice_document_auth_check(current_user):
        raise ForbiddenException("Not authorized to archive notices")

    res = await db.execute(select(GovernmentNotice).where(GovernmentNotice.id == notice_id))
    notice = res.scalar_one_or_none()
    if not notice:
        raise NotFoundException("Notice not found")

    notice.is_deleted = True
    await db.flush()
    return {"status": "archived", "notice_id": notice_id}


@router.post("/{notice_id}/withdraw")
async def withdraw_published_notice(
    notice_id: str,
    reason: str = "Withdrawn by publisher",
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Withdraw a published notice from the canonical feed while preserving audit history."""
    from sqlalchemy import select
    from backend.app.core.exceptions import ForbiddenException, NotFoundException
    from backend.app.modules.notices.jobs import notice_document_auth_check
    from backend.app.modules.notices.models import GovernmentNotice, NoticeAuditEvent
    from backend.app.services.post_service import post_service

    if not await notice_document_auth_check(current_user):
        raise ForbiddenException("Not authorized to withdraw notices")

    res = await db.execute(select(GovernmentNotice).where(GovernmentNotice.id == notice_id))
    notice = res.scalar_one_or_none()
    if not notice:
        raise NotFoundException("Notice not found")

    old_status = notice.status
    notice.status = "withdrawn"
    await post_service.withdraw_post_by_source(db, "government_notice", notice_id)

    audit = NoticeAuditEvent(
        notice_id=notice_id,
        actor_id=current_user.id,
        from_status=old_status,
        to_status="withdrawn",
        reason=reason,
    )
    db.add(audit)
    await db.flush()
    return {"status": "withdrawn", "notice_id": notice_id}


@router.get("/{notice_id}/audit")
async def get_notice_audit_log(
    notice_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Read-only append-only audit log for a notice (admin/reviewer/publisher only; no delete)."""
    from sqlalchemy import select
    from backend.app.core.exceptions import ForbiddenException
    from backend.app.modules.notices.jobs import notice_document_auth_check
    from backend.app.modules.notices.models import (
    ExtractionResult,
    GovernmentNotice,
    HelloSarkarGrievance,
    NoticeAuditEvent,
    NoticeDocument,
    NoticeDraft,
    PublicationRecord,
    ReviewDecision,
)

    if not await notice_document_auth_check(current_user):
        raise ForbiddenException("Not authorized to view notice audit logs")

    res = await db.execute(
        select(NoticeAuditEvent)
        .where(NoticeAuditEvent.notice_id == notice_id)
        .order_by(NoticeAuditEvent.created_at.asc())
    )
    return [
        {
            "id": a.id,
            "from_status": a.from_status,
            "to_status": a.to_status,
            "actor_id": a.actor_id,
            "reason": a.reason,
            "created_at": a.created_at,
        }
        for a in res.scalars().all()
    ]
