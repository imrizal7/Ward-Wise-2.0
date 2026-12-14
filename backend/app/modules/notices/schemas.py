# backend/app/modules/notices/schemas.py
"""Pydantic schemas for Government Notices and Hello Sarkar Grievances.

Fully aligned with frontend TypeScript interfaces in:
- frontend/src/features/government-notices/types.ts
- frontend/src/features/hello-sarkar/types.ts
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


# ==============================================================================
# Government Notice Schemas
# ==============================================================================

class NoticeDocumentUploadResponse(BaseModel):
    """Response after raw notice document upload."""
    document_id: str
    filename: str
    storage_path: str
    mime_type: str
    file_size_bytes: int
    checksum_sha256: str
    uploaded_at: datetime


class NoticeExtractionStartResponse(BaseModel):
    """Response when extraction job completes or is scheduled via JobQueue."""
    job_id: str
    document_id: str
    status: str = "queued"
    extraction_id: Optional[str] = None
    draft_id: Optional[str] = None


# ==============================================================================
# Notice Draft Management Schemas (Phase 3)
# ==============================================================================

class NoticeDraftSummaryResponse(BaseModel):
    """Compact summary of a notice draft for list views."""
    id: str
    title_nepali: str
    title_english: Optional[str] = None
    category: str
    ward_number: Optional[int] = None
    issuer: str
    published_date_bs: Optional[str] = None
    published_date_ad: Optional[datetime] = None
    priority: str
    status: str
    extraction_id: Optional[str] = None
    created_by_user_id: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NoticeDraftListResponse(BaseModel):
    """Paginated list response for notice drafts."""
    items: List[NoticeDraftSummaryResponse]
    total: int
    page: int
    limit: int
    pages: int


class LinkedDocumentMetadata(BaseModel):
    """Safe document metadata for draft details (excluding storage internals/secrets)."""
    id: str
    filename: str
    mime_type: str
    file_size_bytes: int
    checksum_sha256: str
    uploaded_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LinkedExtractionInfo(BaseModel):
    """Extraction payload associated with draft."""
    id: str
    document_id: str
    ai_provider: str
    model_version: str
    raw_ocr_text: Optional[str] = None
    extracted_fields: Dict[str, Any] = Field(default_factory=dict)
    confidence_scores: Dict[str, Any] = Field(default_factory=dict)
    extraction_warnings: List[Any] = Field(default_factory=list)
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DraftReviewItem(BaseModel):
    """Individual review decision record in review history."""
    id: str
    reviewer_user_id: str
    decision: str
    feedback_notes: Optional[str] = None
    reviewed_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DraftPublicationState(BaseModel):
    """Publication state for draft if published."""
    is_published: bool = False
    published_notice_id: Optional[str] = None
    canonical_post_id: Optional[str] = None
    document_url: Optional[str] = None
    document_filename: Optional[str] = None
    published_at: Optional[datetime] = None


class NoticeDraftDetailResponse(BaseModel):
    """Detailed response for a single notice draft."""
    id: str
    title_nepali: str
    title_english: Optional[str] = None
    category: str
    ward_number: Optional[int] = None
    issuer: str
    published_date_bs: Optional[str] = None
    published_date_ad: Optional[datetime] = None
    summary_nepali: Optional[str] = None
    summary_english: Optional[str] = None
    priority: str
    status: str
    extraction_id: Optional[str] = None
    created_by_user_id: str
    created_at: datetime
    updated_at: datetime

    document: Optional[LinkedDocumentMetadata] = None
    extraction: Optional[LinkedExtractionInfo] = None
    reviews: List[DraftReviewItem] = Field(default_factory=list)
    publication: Optional[DraftPublicationState] = None

    model_config = ConfigDict(from_attributes=True)


class NoticeDraftUpdate(BaseModel):
    """Payload to update an editable draft."""
    title_nepali: Optional[str] = Field(default=None, min_length=3, max_length=500)
    title_english: Optional[str] = Field(default=None, max_length=500)
    category: Optional[str] = Field(default=None, max_length=100)
    ward_number: Optional[int] = Field(default=None, ge=1, le=35)
    issuer: Optional[str] = Field(default=None, min_length=2, max_length=255)
    published_date_bs: Optional[str] = Field(default=None, max_length=20)
    published_date_ad: Optional[datetime] = None
    summary_nepali: Optional[str] = None
    summary_english: Optional[str] = None
    priority: Optional[str] = Field(default=None, pattern="^(low|normal|high|urgent)$")
    status: Optional[str] = Field(default=None, description="Direct status mutation via PATCH is prohibited")

    model_config = ConfigDict(extra="forbid")


class GovernmentNoticeBase(BaseModel):
    title_nepali: str = Field(min_length=3, max_length=500)
    title_english: Optional[str] = Field(default=None, max_length=500)
    category: str = Field(default="general")
    ward_number: Optional[int] = None
    issuer: str = Field(default="Ward Office")
    published_date_bs: Optional[str] = None
    published_date_ad: Optional[datetime] = None
    summary_nepali: Optional[str] = None
    summary_english: Optional[str] = None
    priority: str = Field(default="normal")  # low, normal, high, urgent


class GovernmentNoticeCreate(GovernmentNoticeBase):
    """Payload to create notice directly or convert from approved draft."""
    original_document_id: Optional[str] = None
    draft_id: Optional[str] = None


class GovernmentNoticeUpdate(BaseModel):
    title_nepali: Optional[str] = None
    title_english: Optional[str] = None
    category: Optional[str] = None
    ward_number: Optional[int] = None
    issuer: Optional[str] = None
    summary_nepali: Optional[str] = None
    summary_english: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None


class GovernmentNoticeResponse(GovernmentNoticeBase):
    """Authoritative notice representation for API consumers."""
    id: str
    status: str
    original_document_id: Optional[str] = None
    published_by_user_id: str
    published_at: datetime
    created_at: datetime
    updated_at: datetime
    canonical_post_id: Optional[str] = None
    document_url: Optional[str] = None
    document_filename: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)


class NoticeAuditEventResponse(BaseModel):
    """Notice lifecycle audit event for administrative tracing."""
    id: str
    notice_id: str
    actor_id: str
    from_status: str
    to_status: str
    timestamp: datetime
    reason: Optional[str] = None
    request_id: Optional[str] = None
    extra_metadata: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(from_attributes=True)

    def __getitem__(self, item: str) -> Any:
        return getattr(self, item)


class NoticeFilterParams(BaseModel):
    """Query parameters for filtering notices."""
    ward_number: Optional[int] = None
    category: Optional[str] = None
    search: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = "published"
    page: int = Field(default=1, ge=1)
    limit: int = Field(default=20, ge=1, le=100)


class NoticeReviewRequest(BaseModel):
    """Editorial decision payload submitted by reviewer."""
    decision: str = Field(description="approved, rejected, revision_requested")
    feedback_notes: Optional[str] = None


class NoticeReviewResponse(BaseModel):
    id: str
    draft_id: str
    reviewer_user_id: str
    decision: str
    feedback_notes: Optional[str] = None
    reviewed_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# Hello Sarkar Grievance Schemas
# ==============================================================================

class GrievanceCreateRequest(BaseModel):
    """Citizen grievance submission payload."""
    title: str = Field(min_length=5, max_length=255)
    description: str = Field(min_length=10)
    category: str
    ward_number: Optional[int] = None
    department: Optional[str] = None
    severity: str = "normal"
    is_confidential: bool = False
    evidence_urls: List[str] = Field(default_factory=list)


class GrievanceStatusUpdateRequest(BaseModel):
    """Official status update on citizen grievance."""
    status: str = Field(description="under_review, assigned, in_progress, resolved, rejected")
    assigned_officer_name: Optional[str] = None
    resolution_notes: Optional[str] = None


class GrievanceResponse(BaseModel):
    """Citizen grievance representation."""
    id: str
    citizen_user_id: str
    title: str
    description: str
    sanitized_description: Optional[str] = None
    category: str
    ward_number: Optional[int] = None
    department: Optional[str] = None
    severity: str
    status: str
    is_confidential: bool
    hello_sarkar_tracking_id: Optional[str] = None
    assigned_officer_name: Optional[str] = None
    resolution_notes: Optional[str] = None
    resolved_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
