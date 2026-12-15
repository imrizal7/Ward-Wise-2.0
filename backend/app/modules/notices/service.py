# backend/app/modules/notices/service.py
"""Notice Domain Service implementation.

Fulfills Phase 5 Requirements (Person 3):
- Lifecycle transitions: create_notice_record, attach_document, start_processing,
  save_extraction, create_draft, submit_for_review, review_decisions, approve/reject,
  publish (idempotent), archive.
- AuditEvent logging on every state transition.
- Emits domain events through DomainEventBus:
  notice.processing_started, notice.extracted, notice.submitted_for_review,
  notice.approved, notice.rejected, notice.published.
- Enforces role checks and separation of duties:
  notice_editor (upload/draft), notice_reviewer (approve/reject), notice_publisher (publish).
  Separation-of-duties: Reviewer cannot approve their own draft when enabled.
"""

from datetime import datetime
import hashlib
import logging
from typing import Any, Callable, Dict, List, Optional, Tuple, Union
from fastapi import BackgroundTasks, UploadFile
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

import backend.app.models.registry  # noqa: F401

from backend.app.core.exceptions import (
    BadRequestException,
    ForbiddenException,
    NotFoundException,
)
from backend.app.core.protocols import (
    DomainEventBusProtocol,
    JobQueueProtocol,
    PostServiceProtocol,
    StorageServiceProtocol,
)
from backend.app.models.user import User, UserRole
from backend.app.modules.notices.domain_schemas import (
    NoticeExtractionResult,
    NoticeMetadata,
    NoticeStatus,
    validate_notice_transition,
)
from backend.app.modules.notices.models import (
    ExtractionResult,
    GovernmentNotice,
    NoticeAuditEvent,
    NoticeDocument,
    NoticeDraft,
    PublicationRecord,
    ReviewDecision,
)
from backend.app.schemas.post import PostCreate, PostMediaSchema
from backend.app.modules.notices.schemas import NoticeDraftUpdate

logger = logging.getLogger("wardwise.notices.service")

# Allowed roles mapping
ALLOWED_EDITORS = {UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN}
ALLOWED_REVIEWERS = {UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN}
ALLOWED_PUBLISHERS = {UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN}


class NoticeService:
    def __init__(self, separation_of_duties_enabled: bool = True):
        self.separation_of_duties_enabled = separation_of_duties_enabled

    # --------------------------------------------------------------------------
    # Role & Authorization Helpers
    # --------------------------------------------------------------------------
    def check_editor_role(self, actor: User) -> None:
        if actor.role not in ALLOWED_EDITORS:
            raise ForbiddenException("User does not have notice_editor role")

    def check_reviewer_role(self, actor: User) -> None:
        if actor.role not in ALLOWED_REVIEWERS:
            raise ForbiddenException("User does not have notice_reviewer role")

    def check_publisher_role(self, actor: User) -> None:
        if actor.role not in ALLOWED_PUBLISHERS:
            raise ForbiddenException("User does not have notice_publisher role")

    # --------------------------------------------------------------------------
    # Audit Trail Helper
    # --------------------------------------------------------------------------
    async def _log_audit_event(
        self,
        db: AsyncSession,
        notice_id: str,
        actor_id: str,
        from_status: str,
        to_status: str,
        reason: Optional[str] = None,
        request_id: Optional[str] = None,
        extra_metadata: Optional[Dict[str, Any]] = None,
    ) -> NoticeAuditEvent:
        audit = NoticeAuditEvent(
            notice_id=notice_id,
            actor_id=actor_id,
            from_status=from_status,
            to_status=to_status,
            reason=reason,
            request_id=request_id,
            extra_metadata=extra_metadata or {},
        )
        db.add(audit)
        await db.flush()
        return audit

    # --------------------------------------------------------------------------
    # 1. Attach Document (via StorageService)
    # --------------------------------------------------------------------------
    async def attach_document(
        self,
        db: AsyncSession,
        file: UploadFile,
        actor: User,
        storage_service: StorageServiceProtocol,
        request_id: Optional[str] = None,
    ) -> NoticeDocument:
        """Upload and attach raw notice scan or PDF via StorageService."""
        self.check_editor_role(actor)

        # Check content and calculate sha256
        content = await file.read()
        await file.seek(0)
        checksum = hashlib.sha256(content).hexdigest()

        # Save via storage service
        saved = await storage_service.save_file(file, subfolder="notices")
        rel_path = saved.get("path") or saved.get("key")
        if not rel_path and saved.get("url"):
            from backend.app.core.config import settings
            url_val = saved["url"]
            prefix = f"{settings.STATIC_UPLOADS_URL}/"
            if url_val.startswith(prefix):
                rel_path = url_val[len(prefix):]
            else:
                rel_path = url_val.lstrip("/")
        storage_path = rel_path or f"notices/{file.filename}"

        doc = NoticeDocument(
            filename=file.filename or "notice.pdf",
            storage_path=storage_path,
            mime_type=file.content_type or "application/octet-stream",
            file_size_bytes=len(content),
            checksum_sha256=checksum,
            uploaded_by_user_id=actor.id,
        )
        db.add(doc)
        await db.flush()

        # Audit initial upload
        await self._log_audit_event(
            db=db,
            notice_id=doc.id,
            actor_id=actor.id,
            from_status="none",
            to_status=NoticeStatus.UPLOADED.value,
            reason="Document uploaded",
            request_id=request_id,
            extra_metadata={"filename": doc.filename, "file_size_bytes": doc.file_size_bytes},
        )
        return doc

    # --------------------------------------------------------------------------
    # 2. Start Processing (via JobQueue & DomainEventBus)
    # --------------------------------------------------------------------------
    async def start_processing(
        self,
        db: AsyncSession,
        document_id: str,
        actor: User,
        job_queue: JobQueueProtocol,
        event_bus: DomainEventBusProtocol,
        background_tasks: BackgroundTasks,
        ocr_task_fn: Callable[..., Any],
        request_id: Optional[str] = None,
    ) -> NoticeDocument:
        """Transition from uploaded -> processing, emit event, and enqueue OCR job."""
        self.check_editor_role(actor)

        result = await db.execute(select(NoticeDocument).where(NoticeDocument.id == document_id))
        doc = result.scalar_one_or_none()
        if not doc:
            raise NotFoundException("NoticeDocument not found")

        # Validate transition
        validate_notice_transition(NoticeStatus.UPLOADED, NoticeStatus.PROCESSING)

        # Audit
        await self._log_audit_event(
            db=db,
            notice_id=doc.id,
            actor_id=actor.id,
            from_status=NoticeStatus.UPLOADED.value,
            to_status=NoticeStatus.PROCESSING.value,
            reason="Asynchronous OCR extraction scheduled",
            request_id=request_id,
        )

        # Enqueue background OCR task
        job_queue.enqueue(background_tasks, ocr_task_fn, document_id)

        # Emit notice.processing_started (lightweight payload)
        await event_bus.emit(
            "notice.processing_started",
            {
                "document_id": doc.id,
                "actor_id": actor.id,
                "request_id": request_id,
            },
        )
        return doc

    # --------------------------------------------------------------------------
    # 3. Save Extraction
    # --------------------------------------------------------------------------
    async def save_extraction(
        self,
        db: AsyncSession,
        document_id: str,
        extraction: Union[NoticeExtractionResult, Dict[str, Any]],
        actor: User,
        event_bus: DomainEventBusProtocol,
        request_id: Optional[str] = None,
    ) -> ExtractionResult:
        """Save OCR extraction result, validate state transition, and emit notice.extracted."""
        self.check_editor_role(actor)

        result = await db.execute(select(NoticeDocument).where(NoticeDocument.id == document_id))
        doc = result.scalar_one_or_none()
        if not doc:
            raise NotFoundException("NoticeDocument not found")

        validate_notice_transition(NoticeStatus.PROCESSING, NoticeStatus.EXTRACTED)

        if isinstance(extraction, dict):
            extracted_fields = extraction.get("extracted_fields", {})
            confidence_scores = extraction.get("confidence_scores", {})
            extraction_warnings = extraction.get("extraction_warnings", [])
            raw_text = extraction.get("raw_text")
            model_ver = extraction.get("model_version", "gemini-2.5-flash")
        else:
            extracted_fields = extraction.model_dump()
            confidence_scores = {
                k: getattr(v, "confidence", 1.0) for k, v in extracted_fields.items() if isinstance(v, dict)
            }
            extraction_warnings = extraction.warnings
            raw_text = extraction.raw_text
            model_ver = extraction.extractor_version

        if isinstance(extraction, dict):
            ai_prov = extraction.get("ai_provider") or "gemini"
        else:
            ai_prov = getattr(extraction, "ai_provider", None) or getattr(extraction, "engine_name", None) or "gemini"
        if any(w for w in extraction_warnings if "fallback" in w.lower() or "local" in w.lower()):
            if "tesseract" in ai_prov.lower() or any("tesseract" in w.lower() for w in extraction_warnings):
                ai_prov = "local_tesseract"
            else:
                ai_prov = "local_fallback"

        record = ExtractionResult(
            document_id=doc.id,
            raw_ocr_text=raw_text,
            extracted_fields=extracted_fields,
            confidence_scores=confidence_scores,
            extraction_warnings=extraction_warnings,
            ai_provider=ai_prov,
            model_version=model_ver,
        )
        db.add(record)
        await db.flush()

        await self._log_audit_event(
            db=db,
            notice_id=doc.id,
            actor_id=actor.id,
            from_status=NoticeStatus.PROCESSING.value,
            to_status=NoticeStatus.EXTRACTED.value,
            reason="Extraction results saved",
            request_id=request_id,
            extra_metadata={"extraction_id": record.id},
        )

        await event_bus.emit(
            "notice.extracted",
            {
                "document_id": doc.id,
                "extraction_id": record.id,
                "actor_id": actor.id,
                "request_id": request_id,
            },
        )
        return record

    # --------------------------------------------------------------------------
    # 4. Create Draft / Notice Record
    # --------------------------------------------------------------------------
    async def create_draft(
        self,
        db: AsyncSession,
        actor: User,
        metadata: NoticeMetadata,
        extraction_id: Optional[str] = None,
        request_id: Optional[str] = None,
    ) -> NoticeDraft:
        """Create a NoticeDraft staged for review."""
        self.check_editor_role(actor)

        if extraction_id:
            res = await db.execute(select(ExtractionResult).where(ExtractionResult.id == extraction_id))
            if not res.scalar_one_or_none():
                raise NotFoundException("ExtractionResult not found")
            validate_notice_transition(NoticeStatus.EXTRACTED, NoticeStatus.DRAFTED)
        else:
            validate_notice_transition(NoticeStatus.PROCESSING, NoticeStatus.DRAFTED)

        pub_ad = (
            datetime.combine(metadata.notice_date_ad, datetime.min.time())
            if metadata.notice_date_ad
            else None
        )

        draft = NoticeDraft(
            extraction_id=extraction_id,
            title_nepali=metadata.title_ne,
            title_english=metadata.title_en,
            category=metadata.category,
            ward_number=metadata.ward_number,
            issuer=metadata.issuing_authority,
            published_date_bs=metadata.notice_date_bs,
            published_date_ad=pub_ad,
            summary_nepali=metadata.summary_ne,
            summary_english=metadata.summary_en,
            priority=metadata.priority,
            status=NoticeStatus.DRAFTED.value,
            created_by_user_id=actor.id,
        )
        db.add(draft)
        await db.flush()

        from_status = NoticeStatus.EXTRACTED.value if extraction_id else NoticeStatus.PROCESSING.value
        await self._log_audit_event(
            db=db,
            notice_id=draft.id,
            actor_id=actor.id,
            from_status=from_status,
            to_status=NoticeStatus.DRAFTED.value,
            reason="Notice draft created",
            request_id=request_id,
        )
        return draft

    # --------------------------------------------------------------------------
    # 5. Submit for Review
    # --------------------------------------------------------------------------
    async def submit_for_review(
        self,
        db: AsyncSession,
        draft_id: str,
        actor: User,
        event_bus: DomainEventBusProtocol,
        request_id: Optional[str] = None,
    ) -> NoticeDraft:
        """Submit working draft for editorial review."""
        self.check_editor_role(actor)

        res = await db.execute(select(NoticeDraft).where(NoticeDraft.id == draft_id))
        draft = res.scalar_one_or_none()
        if not draft:
            raise NotFoundException("NoticeDraft not found")

        current_status = NoticeStatus(draft.status)
        validate_notice_transition(current_status, NoticeStatus.IN_REVIEW)

        draft.status = NoticeStatus.IN_REVIEW.value
        await db.flush()

        await self._log_audit_event(
            db=db,
            notice_id=draft.id,
            actor_id=actor.id,
            from_status=current_status.value,
            to_status=NoticeStatus.IN_REVIEW.value,
            reason="Submitted for editorial review",
            request_id=request_id,
        )

        await event_bus.emit(
            "notice.submitted_for_review",
            {
                "draft_id": draft.id,
                "actor_id": actor.id,
                "request_id": request_id,
            },
        )
        return draft

    # --------------------------------------------------------------------------
    # 6. Review Decision (Approve / Reject) with Separation of Duties
    # --------------------------------------------------------------------------
    async def review_decision(
        self,
        db: AsyncSession,
        draft_id: str,
        reviewer: User,
        decision: str,  # "approved", "rejected", "drafted"
        event_bus: DomainEventBusProtocol,
        notes: Optional[str] = None,
        request_id: Optional[str] = None,
    ) -> ReviewDecision:
        """Enforce review decision, role checks, and separation-of-duties rules."""
        self.check_reviewer_role(reviewer)

        res = await db.execute(select(NoticeDraft).where(NoticeDraft.id == draft_id))
        draft = res.scalar_one_or_none()
        if not draft:
            raise NotFoundException("NoticeDraft not found")

        # Separation of Duties check
        if self.separation_of_duties_enabled and draft.created_by_user_id == reviewer.id:
            raise ForbiddenException(
                "Separation of duties violation: Reviewer cannot approve or decide on their own submission"
            )

        current_status = NoticeStatus(draft.status)
        decision_clean = decision.lower()
        if decision_clean in ("approve", "approved"):
            target_status = NoticeStatus.APPROVED
            event_name = "notice.approved"
        elif decision_clean in ("reject", "rejected"):
            target_status = NoticeStatus.REJECTED
            event_name = "notice.rejected"
        else:
            raise BadRequestException(f"Unsupported review decision '{decision}'. Use 'approved' or 'rejected'")

        validate_notice_transition(current_status, target_status)

        draft.status = target_status.value

        review = ReviewDecision(
            draft_id=draft.id,
            reviewer_user_id=reviewer.id,
            decision=target_status.value,
            feedback_notes=notes,
            reviewed_at=datetime.utcnow(),
        )
        db.add(review)
        await db.flush()

        await self._log_audit_event(
            db=db,
            notice_id=draft.id,
            actor_id=reviewer.id,
            from_status=current_status.value,
            to_status=target_status.value,
            reason=f"Review decision: {target_status.value}. Notes: {notes or ''}",
            request_id=request_id,
            extra_metadata={"review_id": review.id, "decision": target_status.value},
        )

        await event_bus.emit(
            event_name,
            {
                "draft_id": draft.id,
                "review_id": review.id,
                "reviewer_id": reviewer.id,
                "decision": target_status.value,
                "request_id": request_id,
            },
        )
        return review

    # --------------------------------------------------------------------------
    # 7. Publish (Idempotent Canonical Notice Publication via PostService)
    # --------------------------------------------------------------------------
    async def publish(
        self,
        db: AsyncSession,
        draft_id: str,
        publisher: User,
        post_service: PostServiceProtocol,
        event_bus: DomainEventBusProtocol,
        request_id: Optional[str] = None,
    ) -> GovernmentNotice:
        """Publish approved draft as canonical GovernmentNotice and Post. Fully idempotent."""
        self.check_publisher_role(publisher)

        res = await db.execute(select(NoticeDraft).where(NoticeDraft.id == draft_id))
        draft = res.scalar_one_or_none()
        if not draft:
            raise NotFoundException("NoticeDraft not found")

        # Check if already published for idempotency
        existing_res = await db.execute(
            select(GovernmentNotice).where(GovernmentNotice.id == draft.id)
        )
        existing_notice = existing_res.scalar_one_or_none()

        if existing_notice:
            # Idempotent response: return existing notice without re-creating canonical post
            logger.info("Notice %s already published, returning existing notice (idempotent)", draft.id)
            return existing_notice

        current_status = NoticeStatus(draft.status)
        validate_notice_transition(current_status, NoticeStatus.PUBLISHED)

        # 1. Find original document if available to attach to canonical post
        doc_id = None
        media_schema = None
        if draft.extraction_id:
            ext_res = await db.execute(
                select(ExtractionResult).where(ExtractionResult.id == draft.extraction_id)
            )
            ext = ext_res.scalar_one_or_none()
            if ext and ext.document_id:
                doc_id = ext.document_id
                doc_res = await db.execute(
                    select(NoticeDocument).where(NoticeDocument.id == doc_id)
                )
                doc = doc_res.scalar_one_or_none()
                if doc and doc.storage_path:
                    m_type = "pdf" if (doc.mime_type == "application/pdf" or doc.filename.lower().endswith(".pdf")) else "image"
                    url = doc.storage_path if (doc.storage_path.startswith("/") or doc.storage_path.startswith("http")) else f"/{doc.storage_path}"
                    media_schema = PostMediaSchema(
                        type=m_type,
                        url=url,
                        alt=f"Official Notice Attachment: {doc.filename}",
                        headline=draft.title_nepali or draft.title_english,
                        summary=draft.summary_english or draft.summary_nepali,
                    )

        # 2. Create canonical post via PostService
        post_payload = PostCreate(
            content=draft.summary_nepali or draft.title_nepali,
            ward_number=draft.ward_number,
            media=media_schema,
        )
        canonical_post = await post_service.create_post(
            db=db,
            source_type="government_notice",
            source_id=draft.id,
            author=publisher,
            payload=post_payload,
            system=True,
        )
        canonical_post_id = getattr(canonical_post, "id", str(canonical_post))

        # 3. Create GovernmentNotice
        notice = GovernmentNotice(
            id=draft.id,  # Preserve ID mapping for 1:1 trace
            title_nepali=draft.title_nepali,
            title_english=draft.title_english,
            category=draft.category,
            ward_number=draft.ward_number,
            issuer=draft.issuer,
            published_date_bs=draft.published_date_bs,
            published_date_ad=draft.published_date_ad or datetime.utcnow(),
            summary_nepali=draft.summary_nepali,
            summary_english=draft.summary_english,
            priority=draft.priority,
            status=NoticeStatus.PUBLISHED.value,
            original_document_id=doc_id,
            published_by_user_id=publisher.id,
            published_at=datetime.utcnow(),
            canonical_post_id=canonical_post_id,
        )
        db.add(notice)

        # 4. Create PublicationRecord
        pub_rec = PublicationRecord(
            notice_id=notice.id,
            canonical_post_id=canonical_post_id,
            published_by_user_id=publisher.id,
            notified_ward=draft.ward_number,
            channels_dispatched=["global_feed", "ward_feed"],
        )
        db.add(pub_rec)

        # 5. Update draft status
        draft.status = NoticeStatus.PUBLISHED.value

        await db.flush()

        # Audit
        await self._log_audit_event(
            db=db,
            notice_id=notice.id,
            actor_id=publisher.id,
            from_status=current_status.value,
            to_status=NoticeStatus.PUBLISHED.value,
            reason="Notice published to feed and canonical post created",
            request_id=request_id,
            extra_metadata={"canonical_post_id": canonical_post_id},
        )

        # Emit notice.published
        await event_bus.emit(
            "notice.published",
            {
                "notice_id": notice.id,
                "canonical_post_id": canonical_post_id,
                "publisher_id": publisher.id,
                "ward_number": notice.ward_number,
                "request_id": request_id,
            },
        )
        return notice

    # --------------------------------------------------------------------------
    # 8. Archive
    # --------------------------------------------------------------------------
    async def archive(
        self,
        db: AsyncSession,
        notice_id: str,
        actor: User,
        reason: Optional[str] = None,
        request_id: Optional[str] = None,
    ) -> GovernmentNotice:
        """Archive an active published notice."""
        self.check_publisher_role(actor)

        res = await db.execute(select(GovernmentNotice).where(GovernmentNotice.id == notice_id))
        notice = res.scalar_one_or_none()
        if not notice:
            raise NotFoundException("GovernmentNotice not found")

        current_status = NoticeStatus(notice.status)
        validate_notice_transition(current_status, NoticeStatus.ARCHIVED)

        notice.status = NoticeStatus.ARCHIVED.value
        await db.flush()

        await self._log_audit_event(
            db=db,
            notice_id=notice.id,
            actor_id=actor.id,
            from_status=current_status.value,
            to_status=NoticeStatus.ARCHIVED.value,
            reason=reason or "Notice archived",
            request_id=request_id,
        )
        return notice

    # --------------------------------------------------------------------------
    # 9. Audit Trail Retrieval
    # --------------------------------------------------------------------------
    async def get_audit_trail(
        self,
        db: AsyncSession,
        notice_id: str,
    ) -> List[NoticeAuditEvent]:
        """Fetch all audit events for a notice ordered chronologically, resolving related document/draft IDs."""
        related_ids = {notice_id}

        # 1. If notice_id is a GovernmentNotice, add its original_document_id
        notice_res = await db.execute(
            select(GovernmentNotice).where(GovernmentNotice.id == notice_id)
        )
        notice_obj = notice_res.scalar_one_or_none()
        if notice_obj and notice_obj.original_document_id:
            related_ids.add(notice_obj.original_document_id)

        # 2. Check if notice_id or any related ID is a NoticeDraft, add linked document
        draft_res = await db.execute(
            select(NoticeDraft).where(NoticeDraft.id.in_(related_ids))
        )
        for d in draft_res.scalars().all():
            if d.extraction_id:
                ext_res = await db.execute(
                    select(ExtractionResult).where(ExtractionResult.id == d.extraction_id)
                )
                ext = ext_res.scalar_one_or_none()
                if ext and ext.document_id:
                    related_ids.add(ext.document_id)

        # 3. Check if notice_id is a NoticeDocument, add linked extraction/drafts
        doc_res = await db.execute(
            select(NoticeDocument).where(NoticeDocument.id == notice_id)
        )
        doc = doc_res.scalar_one_or_none()
        if doc:
            ext_res = await db.execute(
                select(ExtractionResult).where(ExtractionResult.document_id == doc.id)
            )
            for ext in ext_res.scalars().all():
                d_res = await db.execute(
                    select(NoticeDraft).where(NoticeDraft.extraction_id == ext.id)
                )
                for d in d_res.scalars().all():
                    related_ids.add(d.id)

        res = await db.execute(
            select(NoticeAuditEvent)
            .where(NoticeAuditEvent.notice_id.in_(related_ids))
            .order_by(NoticeAuditEvent.timestamp.asc())
        )
        return list(res.scalars().all())

    # --------------------------------------------------------------------------
    # 10. List Drafts (Administrative with Ward Scope & Status Filtering)
    # --------------------------------------------------------------------------
    async def list_drafts(
        self,
        db: AsyncSession,
        actor: User,
        status: Optional[str] = None,
        ward_number: Optional[int] = None,
        page: int = 1,
        limit: int = 20,
    ) -> Tuple[List[NoticeDraft], int]:
        """List notice drafts with pagination, status filtering, and administrative ward scoping."""
        if actor.role not in ALLOWED_EDITORS:
            raise ForbiddenException("User does not have administrative access to view notice drafts")

        # Ward scoping check
        if actor.role == UserRole.WARD_OFFICIAL and actor.ward_number is not None:
            if ward_number is not None and ward_number != actor.ward_number:
                raise ForbiddenException("Cannot query drafts from another ward")
            effective_ward = actor.ward_number
        else:
            effective_ward = ward_number

        # Status validation
        if status is not None:
            valid_statuses = {"drafted", "in_review", "approved", "rejected", "published", "archived"}
            if status not in valid_statuses:
                raise BadRequestException(
                    f"Invalid status filter '{status}'. Valid statuses: {sorted(list(valid_statuses))}"
                )

        stmt = select(NoticeDraft)
        count_stmt = select(func.count(NoticeDraft.id))

        if status:
            stmt = stmt.where(NoticeDraft.status == status)
            count_stmt = count_stmt.where(NoticeDraft.status == status)

        if effective_ward is not None:
            stmt = stmt.where(NoticeDraft.ward_number == effective_ward)
            count_stmt = count_stmt.where(NoticeDraft.ward_number == effective_ward)

        # Count total
        count_res = await db.execute(count_stmt)
        total = count_res.scalar_one() or 0

        # Pagination & ordering
        offset = (page - 1) * limit
        stmt = stmt.order_by(NoticeDraft.created_at.desc()).limit(limit).offset(offset)
        result = await db.execute(stmt)
        items = list(result.scalars().all())

        return items, total

    # --------------------------------------------------------------------------
    # 11. Retrieve Draft Details (with Document, Extraction, Reviews, Publication)
    # --------------------------------------------------------------------------
    async def get_draft(
        self,
        db: AsyncSession,
        draft_id: str,
        actor: User,
    ) -> Dict[str, Any]:
        """Retrieve full draft record including document metadata, extraction, reviews, and publication state."""
        if actor.role not in ALLOWED_EDITORS:
            raise ForbiddenException("User does not have administrative access to view notice drafts")

        res = await db.execute(select(NoticeDraft).where(NoticeDraft.id == draft_id))
        draft = res.scalar_one_or_none()
        if not draft:
            raise NotFoundException(f"NoticeDraft '{draft_id}' not found")

        # Scope restrictions: Ward officials cannot access drafts from another ward
        if actor.role == UserRole.WARD_OFFICIAL and actor.ward_number is not None:
            if draft.ward_number is not None and draft.ward_number != actor.ward_number:
                raise ForbiddenException("Cannot access drafts from another ward")

        # Linked document metadata & extraction info
        doc_meta = None
        ext_info = None
        if draft.extraction_id:
            ext_res = await db.execute(
                select(ExtractionResult).where(ExtractionResult.id == draft.extraction_id)
            )
            ext = ext_res.scalar_one_or_none()
            if ext:
                ext_info = {
                    "id": ext.id,
                    "document_id": ext.document_id,
                    "ai_provider": ext.ai_provider,
                    "model_version": ext.model_version,
                    "raw_ocr_text": ext.raw_ocr_text,
                    "extracted_fields": ext.extracted_fields,
                    "confidence_scores": ext.confidence_scores,
                    "extraction_warnings": ext.extraction_warnings,
                    "created_at": ext.created_at,
                }
                # Find document metadata (safe: no storage_path or secrets)
                doc_res = await db.execute(
                    select(NoticeDocument).where(NoticeDocument.id == ext.document_id)
                )
                doc = doc_res.scalar_one_or_none()
                if doc:
                    doc_meta = {
                        "id": doc.id,
                        "filename": doc.filename,
                        "mime_type": doc.mime_type,
                        "file_size_bytes": doc.file_size_bytes,
                        "checksum_sha256": doc.checksum_sha256,
                        "uploaded_at": doc.created_at,
                    }

        # Review history
        reviews_res = await db.execute(
            select(ReviewDecision)
            .where(ReviewDecision.draft_id == draft.id)
            .order_by(ReviewDecision.reviewed_at.asc())
        )
        reviews = [
            {
                "id": r.id,
                "reviewer_user_id": r.reviewer_user_id,
                "decision": r.decision,
                "feedback_notes": r.feedback_notes,
                "reviewed_at": r.reviewed_at,
            }
            for r in reviews_res.scalars().all()
        ]

        # Publication state
        notice_res = await db.execute(
            select(GovernmentNotice).where(GovernmentNotice.id == draft.id)
        )
        published_notice = notice_res.scalar_one_or_none()
        publication_state = {
            "is_published": published_notice is not None or draft.status == "published",
            "published_notice_id": published_notice.id if published_notice else None,
            "canonical_post_id": published_notice.canonical_post_id if published_notice else None,
            "published_at": published_notice.published_at if published_notice else None,
        }

        return {
            "id": draft.id,
            "title_nepali": draft.title_nepali,
            "title_english": draft.title_english,
            "category": draft.category,
            "ward_number": draft.ward_number,
            "issuer": draft.issuer,
            "published_date_bs": draft.published_date_bs,
            "published_date_ad": draft.published_date_ad,
            "summary_nepali": draft.summary_nepali,
            "summary_english": draft.summary_english,
            "priority": draft.priority,
            "status": draft.status,
            "extraction_id": draft.extraction_id,
            "created_by_user_id": draft.created_by_user_id,
            "created_at": draft.created_at,
            "updated_at": draft.updated_at,
            "document": doc_meta,
            "extraction": ext_info,
            "reviews": reviews,
            "publication": publication_state,
        }

    # --------------------------------------------------------------------------
    # 12. Update Draft (Field Updates, Scope Protection, Lifecycle & Audit)
    # --------------------------------------------------------------------------
    async def update_draft(
        self,
        db: AsyncSession,
        draft_id: str,
        actor: User,
        payload: NoticeDraftUpdate,
        request_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Update draft metadata while preserving documents and recording audit events."""
        if actor.role not in ALLOWED_EDITORS:
            raise ForbiddenException("User does not have administrative access to update notice drafts")

        res = await db.execute(select(NoticeDraft).where(NoticeDraft.id == draft_id))
        draft = res.scalar_one_or_none()
        if not draft:
            raise NotFoundException(f"NoticeDraft '{draft_id}' not found")

        # Arbitrary status transition prohibition
        if payload.status is not None:
            raise BadRequestException(
                "Arbitrary status transitions are not permitted via PATCH. Use the dedicated submit-review, decide, or publish endpoints."
            )

        # Permitted lifecycle state check:
        # Only drafted, in_review, and rejected drafts can be edited.
        EDITABLE_STATUSES = {
            NoticeStatus.DRAFTED.value,
            NoticeStatus.IN_REVIEW.value,
            NoticeStatus.REJECTED.value,
        }
        if draft.status not in EDITABLE_STATUSES:
            raise BadRequestException(
                f"Cannot edit draft in '{draft.status}' status. Only drafts in 'drafted', 'in_review', or 'rejected' states can be modified."
            )

        # Cross-ward protection
        if actor.role == UserRole.WARD_OFFICIAL and actor.ward_number is not None:
            if draft.ward_number is not None and draft.ward_number != actor.ward_number:
                raise ForbiddenException("Cannot modify drafts from another ward")
            if payload.ward_number is not None and payload.ward_number != actor.ward_number:
                raise ForbiddenException("Cannot assign draft to another ward")

        # Extract fields to update
        update_data = payload.model_dump(exclude_unset=True)
        changed_fields = {}
        for field, new_value in update_data.items():
            if field == "status":
                continue
            old_value = getattr(draft, field, None)
            if old_value != new_value:
                setattr(draft, field, new_value)
                changed_fields[field] = {
                    "old": str(old_value) if old_value is not None else None,
                    "new": str(new_value) if new_value is not None else None,
                }

        if changed_fields:
            draft.updated_at = datetime.utcnow()
            await db.flush()

            # Record audit event
            await self._log_audit_event(
                db=db,
                notice_id=draft.id,
                actor_id=actor.id,
                from_status=draft.status,
                to_status=draft.status,
                reason="Draft fields updated",
                request_id=request_id,
                extra_metadata={"changed_fields": list(changed_fields.keys()), "changes": changed_fields},
            )

        # Return full detail
        return await self.get_draft(db=db, draft_id=draft.id, actor=actor)


notice_service = NoticeService()
