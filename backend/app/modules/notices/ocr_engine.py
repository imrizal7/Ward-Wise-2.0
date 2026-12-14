"""OCR Engine Interface and Multi-Page OCR Models.

Defines:
- OCRPageResult: Text, confidence, layout hints, and detected script per page.
- OCRDocumentResult: Collection of pages, aggregated text, and metadata.
- OCREngine Protocol: Standard signature:
  extract(document_bytes_or_stream, mime, languages=['nep','eng']) -> OCRDocumentResult
"""

import io
from typing import Any, BinaryIO, Dict, List, Optional, Protocol, Union, runtime_checkable
from pydantic import BaseModel, Field


class OCRPageResult(BaseModel):
    """Result of OCR extraction for a single page."""
    page_number: int
    text: str
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    layout_hints: Dict[str, Any] = Field(
        default_factory=dict,
        description="Layout details: blocks, lines, detected orientation, headers, tables",
    )
    detected_script: str = "unknown"  # devanagari, latin, mixed


class OCRDocumentResult(BaseModel):
    """Aggregated OCR result across all pages in a document."""
    pages: List[OCRPageResult] = Field(default_factory=list)
    raw_text: str = ""
    overall_confidence: float = 0.0
    engine_name: str = ""
    model_version: Optional[str] = None
    pages_count: int = 0
    warnings: List[str] = Field(default_factory=list)


DocumentInput = Union[bytes, BinaryIO, io.BytesIO]


@runtime_checkable
class OCREngine(Protocol):
    """Protocol for pluggable document text and layout extraction engines."""

    async def extract(
        self,
        document_bytes_or_stream: DocumentInput,
        mime: str,
        languages: Optional[List[str]] = None,
    ) -> OCRDocumentResult:
        """Extract text, per-page layout hints, and confidence from document.
        
        Args:
            document_bytes_or_stream: Raw bytes or file-like binary stream.
            mime: MIME type ('application/pdf', 'image/png', 'image/jpeg', etc.).
            languages: ISO language codes for OCR recognition (default: ['nep', 'eng']).
        """
        ...
