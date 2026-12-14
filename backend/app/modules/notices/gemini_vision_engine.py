"""Gemini Vision OCR Engine Implementation.

Routes multimodal document OCR through the single AIProvider interface
(GeminiAdapter / FakeProvider), ensuring single provider pattern compliance.
"""

import io
import logging
from typing import Any, List, Optional
from pydantic import BaseModel, Field

from backend.app.modules.ai.protocols import AIProvider, ModelConfig
from backend.app.modules.notices.normalization import detect_script, normalize_devanagari_text
from backend.app.modules.notices.ocr_engine import DocumentInput, OCRDocumentResult, OCRPageResult

logger = logging.getLogger("wardwise.ocr.gemini")


class GeminiVisionPageText(BaseModel):
    page_number: int = 1
    extracted_text: str = ""
    estimated_confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    detected_orientation_degrees: int = 0
    header_found: Optional[str] = None
    notable_entities: List[str] = Field(default_factory=list)


class GeminiVisionOCRSchema(BaseModel):
    pages: List[GeminiVisionPageText] = Field(default_factory=list)
    full_document_text: str = ""
    primary_language: str = "ne"
    overall_confidence: float = 0.85
    warnings: List[str] = Field(default_factory=list)


def _read_bytes(input_data: DocumentInput) -> bytes:
    if isinstance(input_data, bytes):
        return input_data
    if hasattr(input_data, "read"):
        current_pos = input_data.tell() if hasattr(input_data, "tell") else 0
        data = input_data.read()
        if hasattr(input_data, "seek"):
            input_data.seek(current_pos)
        return data
    raise ValueError("Invalid document input: expected bytes or stream")


class GeminiVisionEngine:
    """Gemini Vision Multimodal OCR Engine wrapping the configured AIProvider."""

    def __init__(self, provider: AIProvider):
        self.provider = provider

    async def extract(
        self,
        document_bytes_or_stream: DocumentInput,
        mime: Optional[str] = None,
        languages: Optional[List[str]] = None,
        *,
        content_type: Optional[str] = None,
        **kwargs: Any,
    ) -> OCRDocumentResult:
        doc_bytes = _read_bytes(document_bytes_or_stream)
        effective_mime = content_type or mime or "application/pdf"
        clean_mime = effective_mime.lower().split(";")[0].strip()

        prompt = (
            "You are an expert OCR engine for official government notices in Nepal. "
            "Extract all text verbatim preserving paragraph breaks, headers, dates (in Bikram Sambat and AD), "
            "chalani/patra sankhya, and signatures. "
            "Output the transcription per page with confidence scores."
        )

        try:
            # Invoking multimodal extraction via AIProvider
            res = await self.provider.extract_document_data(
                file_bytes=doc_bytes,
                mime_type=clean_mime,
                extraction_schema=GeminiVisionOCRSchema,
                instructions=prompt,
                config=ModelConfig(temperature=0.1, max_output_tokens=4096),
            )

            ocr_pages: List[OCRPageResult] = []
            for p in res.pages:
                norm_text = normalize_devanagari_text(p.extracted_text)
                script, ratio = detect_script(norm_text)
                ocr_pages.append(
                    OCRPageResult(
                        page_number=p.page_number,
                        text=norm_text,
                        confidence=p.estimated_confidence,
                        layout_hints={
                            "orientation": p.detected_orientation_degrees,
                            "header": p.header_found,
                            "entities": p.notable_entities,
                            "devanagari_ratio": ratio,
                        },
                        detected_script=script,
                    )
                )

            full_text = normalize_devanagari_text(res.full_document_text or "\n\n".join(p.text for p in ocr_pages))

            return OCRDocumentResult(
                pages=ocr_pages,
                raw_text=full_text,
                overall_confidence=res.overall_confidence,
                engine_name="GeminiVisionEngine",
                model_version=getattr(self.provider, "default_model", "gemini-3.8-flash"),
                pages_count=len(ocr_pages) if ocr_pages else 1,
                warnings=res.warnings,
            )

        except Exception as e:
            logger.error(f"Gemini Vision extraction failed: {str(e)}")
            from backend.app.core.config import settings
            err_msg = str(e)
            is_auth_err = any(
                token in err_msg
                for token in (
                    "401",
                    "UNAUTHENTICATED",
                    "API key not valid",
                    "ACCESS_TOKEN_TYPE_UNSUPPORTED",
                    "API_KEY_INVALID",
                    "403",
                    "PERMISSION_DENIED",
                )
            )
            # If an API key was explicitly configured, do NOT silently mask invalid credentials
            configured_key = getattr(settings, "GEMINI_API_KEY", "") or getattr(self.provider, "api_key", "")
            if configured_key and is_auth_err:
                raise RuntimeError(
                    f"Gemini API authentication failed with configured credentials: {err_msg}. "
                    "Please verify GEMINI_API_KEY in .env is an active Google AI Studio Developer API key."
                ) from e

            # In non-production without an API key, use local development fallback
            if not configured_key and getattr(settings, "ENVIRONMENT", "development") != "production":
                logger.warning("No GEMINI_API_KEY configured; using local development OCR fallback in development mode.")
                try:
                    from backend.app.modules.notices.tesseract_engine import TesseractEngine
                    fallback_res = await TesseractEngine().extract(doc_bytes, mime=clean_mime)
                    if fallback_res.raw_text and fallback_res.raw_text.strip():
                        fallback_res.engine_name = "GeminiVisionEngine"
                        fallback_res.model_version = "gemini-local-fallback"
                        fallback_res.warnings.append("Gemini API key not configured; used local Tesseract OCR fallback.")
                        return fallback_res
                except Exception:
                    pass
                from backend.app.modules.ai.fake_provider import FakeProvider
                fake_res = await GeminiVisionEngine(provider=FakeProvider()).extract(
                    doc_bytes, content_type=clean_mime
                )
                fake_res.engine_name = "GeminiVisionEngine"
                fake_res.model_version = "gemini-local-fallback"
                fake_res.warnings.append("Gemini API key not configured; used local development fallback engine.")
                return fake_res
            raise
