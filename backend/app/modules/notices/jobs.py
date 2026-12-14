"""OCR background job handler and notice-document storage policy registration."""

import asyncio
import logging
import os
import tempfile
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Optional

import backend.app.models.registry  # noqa: F401
from backend.app.core.events import event_bus
from backend.app.core.exceptions import BadRequestException
from backend.app.modules.notices.ocr_engine import OCRDocumentResult, OCREngine
from backend.app.services.job_queue import job_handler_registry
from backend.app.services.storage_service import storage_policy_registry

logger = logging.getLogger("wardwise.notices.jobs")

MAX_OCR_PAGES = 25
DEFAULT_OCR_TIMEOUT_SECONDS = 180.0
DEFAULT_OCR_CONCURRENCY = 4

_ocr_semaphore = asyncio.Semaphore(DEFAULT_OCR_CONCURRENCY)


class NoticeOCRError(Exception):
    """Non-retryable or domain-specific OCR processing error."""

    def __init__(self, message: str, retryable: bool = False) -> None:
        super().__init__(message)
        self.retryable = retryable


def _inspect_pdf_limits(data: bytes, max_pages: int = MAX_OCR_PAGES) -> None:
    """Check for password-protected PDFs and page count caps."""
    if not data:
        raise NoticeOCRError("Corrupt or empty document", retryable=False)

    is_pdf = data.startswith(b"%PDF-")
    if is_pdf:
        if b"/Encrypt" in data:
            raise NoticeOCRError("Password-protected PDFs are not supported", retryable=False)
        # Heuristic page count check (or pypdf if installed)
        page_count = data.count(b"/Type /Page") - data.count(b"/Type /Pages")
        if page_count > max_pages:
            raise NoticeOCRError(
                f"PDF page count ({page_count}) exceeds cap of {max_pages}",
                retryable=False,
            )


async def notice_document_auth_check(actor: Any, record: Optional[Any] = None) -> bool:
    """Allow notice_editor, notice_reviewer, notice_publisher, admins, or system."""
    if actor is None or getattr(actor, "is_system", False):
        return True
    role = getattr(actor, "role", None)
    role_val = getattr(role, "value", str(role)).lower() if role else ""
    if role_val in {"admin", "super_admin", "municipality_admin", "ward_official"}:
        return True
    perms = getattr(actor, "permissions", set()) or set()
    return bool(
        {"notice_editor", "notice_reviewer", "notice_publisher"} & set(perms)
    )


class NoticeOCRJobHandler:
    """Idempotent OCR job handler for `notice.process_document`."""

    def __init__(
        self,
        storage_service: Any,
        ocr_engine: OCREngine,
        document_repo: Any,
        max_pages: int = MAX_OCR_PAGES,
        timeout_seconds: float = DEFAULT_OCR_TIMEOUT_SECONDS,
    ) -> None:
        self.storage = storage_service
        self.ocr_engine = ocr_engine
        self.repo = document_repo
        self.max_pages = max_pages
        self.timeout_seconds = timeout_seconds

    async def handle(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        notice_document_id = payload["notice_document_id"]
        version = int(payload.get("version", 1))

        # Idempotency: if extraction result for this (doc_id, version) already exists, return it
        existing = await self.repo.get_extraction(notice_document_id, version)
        if existing is not None:
            return {"status": "already_extracted", "extraction_id": existing["id"], "version": version}

        doc = await self.repo.get_document(notice_document_id)
        if not doc:
            raise NoticeOCRError(f"NoticeDocument '{notice_document_id}' not found", retryable=False)

        tmp_path: Optional[str] = None
        async with _ocr_semaphore:
            try:
                storage_key = (
                    doc.get("storage_key") or doc.get("storage_path")
                    if isinstance(doc, dict)
                    else (getattr(doc, "storage_key", None) or getattr(doc, "storage_path", None))
                )
                stream = await self.storage.get_stream(storage_key)
                data = stream.read() if hasattr(stream, "read") else bytes(stream)

                _inspect_pdf_limits(data, max_pages=self.max_pages)

                # Write to temp file for memory-safe processing and clean up in finally
                fd, tmp_path = tempfile.mkstemp(prefix="wardwise_ocr_", suffix=".bin")
                os.close(fd)
                with open(tmp_path, "wb") as f:
                    f.write(data)

                content_type = (
                    doc.get("content_type") or doc.get("mime_type")
                    if isinstance(doc, dict)
                    else (getattr(doc, "content_type", None) or getattr(doc, "mime_type", None))
                ) or "application/pdf"

                try:
                    output: OCRDocumentResult = await asyncio.wait_for(
                        self.ocr_engine.extract(data, content_type=content_type),
                        timeout=self.timeout_seconds,
                    )
                except TypeError:
                    output: OCRDocumentResult = await asyncio.wait_for(
                        self.ocr_engine.extract(data, content_type),
                        timeout=self.timeout_seconds,
                    )

                extraction = await self.repo.save_extraction(
                    notice_document_id=notice_document_id,
                    version=version,
                    output=output,
                )
                await self.repo.update_document_status(notice_document_id, "extracted")

                await event_bus.emit(
                    "notice.extracted",
                    {
                        "notice_document_id": notice_document_id,
                        "extraction_id": extraction["id"],
                        "version": version,
                    },
                )
                return {"status": "extracted", "extraction_id": extraction["id"], "version": version}
            except Exception as exc:
                await self.repo.update_document_status(notice_document_id, "failed", error=str(exc))
                await event_bus.emit(
                    "notice.extraction_failed",
                    {"notice_document_id": notice_document_id, "error": str(exc)},
                )
                raise
            finally:
                if tmp_path and os.path.exists(tmp_path):
                    try:
                        os.remove(tmp_path)
                    except OSError:
                        pass


def get_default_ocr_engine() -> OCREngine:
    """Return configured GeminiVisionEngine with GeminiAdapter (or FakeProvider if no API key or in unit tests)."""
    from backend.app.core.config import settings
    from backend.app.modules.notices.gemini_vision_engine import GeminiVisionEngine

    is_testing = "PYTEST_CURRENT_TEST" in os.environ or getattr(settings, "TESTING", False)
    api_key = getattr(settings, "GEMINI_API_KEY", "")
    if api_key and not is_testing:
        from backend.app.modules.ai.gemini_adapter import GeminiAdapter
        return GeminiVisionEngine(provider=GeminiAdapter(api_key=api_key))
    else:
        from backend.app.modules.ai.fake_provider import FakeProvider
        return GeminiVisionEngine(provider=FakeProvider())


async def default_notice_process_document_handler(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Production JobWorker handler for 'notice.process_document'."""
    from backend.app.db.session import AsyncSessionLocal
    from backend.app.services.storage_service import StorageService
    from backend.app.modules.notices.repositories import SQLAlchemyNoticeDocumentRepository

    async with AsyncSessionLocal() as db:
        storage = StorageService(db=db)
        repo = SQLAlchemyNoticeDocumentRepository(db=db)
        engine = get_default_ocr_engine()
        handler = NoticeOCRJobHandler(
            storage_service=storage,
            ocr_engine=engine,
            document_repo=repo,
        )
        try:
            res = await handler.handle(payload)
            await db.commit()
            return res
        except Exception:
            await db.commit()
            raise


def register_notice_jobs_and_policies(handler: Optional[Callable[[Dict[str, Any]], Any]] = None) -> None:
    """Register notice_document storage policy and notice.process_document job handler."""
    storage_policy_registry.register(
        purpose="notice_document",
        allowed_mimes={"application/pdf", "image/png", "image/jpeg"},
        max_size_bytes=20 * 1024 * 1024,
        auth_check=notice_document_auth_check,
    )
    effective_handler = handler if handler is not None else default_notice_process_document_handler
    job_handler_registry.register("notice.process_document", effective_handler)
