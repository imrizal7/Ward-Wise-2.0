"""SQLAlchemy Persistence Adapter for Notice Document OCR Jobs."""

import logging
from typing import Any, Dict, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.modules.notices.models import (
    ExtractionResult,
    NoticeAuditEvent,
    NoticeDocument,
)
from backend.app.modules.notices.ocr_engine import OCRDocumentResult

logger = logging.getLogger("wardwise.notices.repositories")


class SQLAlchemyNoticeDocumentRepository:
    """Production SQLAlchemy persistence adapter for NoticeOCRJobHandler."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_document(self, doc_id: str) -> Optional[Dict[str, Any]]:
        """Fetch notice document by id and return dict required by OCR handler."""
        stmt = select(NoticeDocument).where(
            NoticeDocument.id == doc_id,
            NoticeDocument.is_deleted == False,
        )
        res = await self.db.execute(stmt)
        doc = res.scalar_one_or_none()
        if not doc:
            return None
        return {
            "id": doc.id,
            "filename": doc.filename,
            "storage_path": doc.storage_path,
            "storage_key": doc.storage_path,
            "content_type": doc.mime_type,
            "mime_type": doc.mime_type,
            "file_size_bytes": doc.file_size_bytes,
            "checksum_sha256": doc.checksum_sha256,
            "uploaded_by_user_id": doc.uploaded_by_user_id,
        }

    async def get_extraction(self, doc_id: str, version: int = 1) -> Optional[Dict[str, Any]]:
        """Return existing extraction result for document and version for idempotency."""
        stmt = (
            select(ExtractionResult)
            .where(ExtractionResult.document_id == doc_id)
            .order_by(ExtractionResult.created_at.desc())
        )
        res = await self.db.execute(stmt)
        results = res.scalars().all()
        for ext in results:
            fields = ext.extracted_fields or {}
            ext_ver = fields.get("version") or fields.get("_version", 1)
            if int(ext_ver) == int(version):
                return {
                    "id": ext.id,
                    "notice_document_id": ext.document_id,
                    "version": version,
                    "raw_text": ext.raw_ocr_text,
                    "confidence": (ext.confidence_scores or {}).get("overall", 0.0),
                }
        return None

    async def save_extraction(
        self,
        notice_document_id: str,
        version: int,
        output: OCRDocumentResult,
    ) -> Dict[str, Any]:
        """Persist OCR result as an ExtractionResult row."""
        pages_data = []
        if hasattr(output, "pages") and output.pages:
            for p in output.pages:
                pages_data.append({
                    "page_number": p.page_number,
                    "text": p.text,
                    "confidence": p.confidence,
                    "layout_hints": getattr(p, "layout_hints", {}),
                    "detected_script": getattr(p, "detected_script", "unknown"),
                })

        extracted_fields = {
            "version": version,
            "_version": version,
            "pages_count": getattr(output, "pages_count", len(pages_data)),
            "pages": pages_data,
        }
        confidence_scores = {"overall": getattr(output, "overall_confidence", 0.0)}

        engine_name = getattr(output, "engine_name", "GeminiVisionEngine") or "GeminiVisionEngine"
        warnings = getattr(output, "warnings", []) or []
        model_ver = getattr(output, "model_version", None)

        is_fallback = any("fallback" in str(w).lower() or "unavailable" in str(w).lower() for w in warnings)
        if "tesseract" in engine_name.lower():
            ai_provider_str = "local_tesseract"
            model_ver = model_ver or "local-tesseract"
        else:
            ai_provider_str = "GeminiVisionEngine" if "gemini" in engine_name.lower() else engine_name
            if not model_ver:
                model_ver = "gemini-local-fallback" if is_fallback else "gemini-2.5-flash"

        record = ExtractionResult(
            document_id=notice_document_id,
            raw_ocr_text=output.raw_text,
            extracted_fields=extracted_fields,
            confidence_scores=confidence_scores,
            extraction_warnings=getattr(output, "warnings", []) or [],
            ai_provider=ai_provider_str,
            model_version=model_ver,
        )
        self.db.add(record)
        await self.db.flush()

        return {
            "id": record.id,
            "notice_document_id": record.document_id,
            "version": version,
            "raw_text": record.raw_ocr_text,
            "confidence": getattr(output, "overall_confidence", 0.0),
        }

    async def update_document_status(
        self,
        doc_id: str,
        status: str,
        error: Optional[str] = None,
    ) -> None:
        """Record notice audit event for status transition and error tracking."""
        stmt = (
            select(NoticeAuditEvent)
            .where(NoticeAuditEvent.notice_id == doc_id)
            .order_by(NoticeAuditEvent.timestamp.desc())
            .limit(1)
        )
        res = await self.db.execute(stmt)
        latest_audit = res.scalar_one_or_none()
        from_status = latest_audit.to_status if latest_audit else "uploaded"

        audit = NoticeAuditEvent(
            notice_id=doc_id,
            actor_id="system",
            from_status=from_status,
            to_status=status,
            reason=error or f"Notice document OCR status updated to {status}",
            extra_metadata={"error": error} if error else {},
        )
        self.db.add(audit)
        await self.db.flush()
