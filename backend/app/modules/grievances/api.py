"""Hello Sarkar Internal Grievance Management Workflow API."""

import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.dependencies import get_current_user, require_role
from backend.app.core.exceptions import BadRequestException, ForbiddenException, NotFoundException
from backend.app.db.session import get_db
from backend.app.models.user import User, UserRole
from backend.app.modules.ai.gemini_adapter import GeminiAdapter
from backend.app.modules.grievances.models import Grievance, GrievanceEvent, GrievanceStatus
from backend.app.modules.notifications.models import NotificationType
from backend.app.modules.notifications.schemas import NotificationCreate
from backend.app.modules.notifications.service import NotificationService
from backend.app.services.storage_service import storage_policy_registry

logger = logging.getLogger("wardwise.grievances")

router = APIRouter()

_PHONE_RE = re.compile(r"(\+?\d[\d\-\s]{7,}\d)")
_EMAIL_RE = re.compile(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+")


def _strip_pii(text: str) -> str:
    text = _PHONE_RE.sub("[REDACTED_PHONE]", text)
    text = _EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    return text


def _generate_reference_number(ward_number: Optional[int] = None) -> str:
    year = datetime.now(timezone.utc).year
    suffix = uuid.uuid4().hex[:6].upper()
    if ward_number is not None:
        return f"HS-{year}-W{ward_number}-{suffix}"
    return f"HS-{year}-{suffix}"


async def grievance_attachment_auth_check(actor: Any, record: Optional[Any] = None) -> bool:
    if actor is None:
        return False
    if record is None:
        return True
    # Allow owner
    if str(getattr(actor, "id", "")) == str(getattr(record, "owner_id", "")):
        return True
    # Allow authorized officials and admins
    role = getattr(actor, "role", None)
    role_val = getattr(role, "value", str(role))
    if role_val in ("super_admin", "municipality_admin"):
        return True
    if role_val == "ward_official":
        actor_ward = getattr(actor, "ward_number", None)
        record_ward = getattr(record, "ward_number", None)
        if actor_ward is None or record_ward is None or actor_ward == record_ward:
            return True
    return False


def register_grievance_storage_policy() -> None:
    storage_policy_registry.register(
        purpose="grievance_attachment",
        allowed_mimes={"application/pdf", "image/png", "image/jpeg", "image/webp"},
        max_size_bytes=10 * 1024 * 1024,
        auth_check=grievance_attachment_auth_check,
    )


class GrievanceCreate(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    description: str = Field(min_length=5)
    category: str = "general"
    authority: str = "Municipality Office"
    ward_number: Optional[int] = None
    desired_outcome: Optional[str] = None
    attachments: List[str] = Field(default_factory=list)
    status: Optional[GrievanceStatus] = None


class OfficialGrievanceReview(BaseModel):
    status: GrievanceStatus
    status_notes: Optional[str] = Field(default=None, max_length=2000)


class GrievanceUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    authority: Optional[str] = None
    ward_number: Optional[int] = None
    desired_outcome: Optional[str] = None
    status: Optional[GrievanceStatus] = None
    status_notes: Optional[str] = None


class AISuggestRequest(BaseModel):
    opt_in: bool = False
    include_contact: bool = False


class SubmitMarkRequest(BaseModel):
    reference_number: str = Field(min_length=1, max_length=100)


class GrievanceEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    grievance_id: str
    actor_id: str
    action: str
    metadata_json: Dict[str, Any]
    created_at: datetime


class GrievanceDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    owner_id: str
    category: str
    authority: str
    ward_number: Optional[int] = None
    title: str
    description: str
    desired_outcome: Optional[str] = None
    attachments: List[str] = Field(default_factory=list)
    status: GrievanceStatus
    reference_number: Optional[str] = None
    status_notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    citizen_name: Optional[str] = None


class GrievanceStatsResponse(BaseModel):
    total_count: int
    submitted_count: int
    under_review_count: int
    in_progress_count: int
    resolved_count: int
    rejected_count: int
    ward_filter: Optional[int] = None
    by_ward: Dict[int, int] = Field(default_factory=dict)


async def _get_owned_grievance(db: AsyncSession, grievance_id: str, user: User) -> Grievance:
    res = await db.execute(
        select(Grievance).where(Grievance.id == grievance_id, Grievance.is_deleted == False)
    )
    g = res.scalar_one_or_none()
    if not g:
        raise NotFoundException("Grievance not found")
    if g.owner_id != user.id:
        raise ForbiddenException("Only the grievance owner can access this record")
    return g


async def _get_authorized_grievance(db: AsyncSession, grievance_id: str, user: User) -> Grievance:
    res = await db.execute(
        select(Grievance).where(Grievance.id == grievance_id, Grievance.is_deleted == False)
    )
    g = res.scalar_one_or_none()
    if not g:
        raise NotFoundException("Grievance not found")
    # Owner always has access
    if g.owner_id == user.id:
        return g
    # Ward Official: only within assigned ward
    if user.role == UserRole.WARD_OFFICIAL:
        if user.ward_number is not None and g.ward_number is not None and g.ward_number != user.ward_number:
            raise ForbiddenException("Ward official cannot access grievances from other wards")
        return g
    # Super Admin and Municipality Admin have oversight
    if user.role in (UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN):
        return g
    raise ForbiddenException("Only the grievance owner or authorized ward officials can access this record")


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_grievance(
    payload: GrievanceCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Submit a civic grievance directly to WardWise (Option A internal workflow)."""
    initial_status = payload.status if payload.status else GrievanceStatus.SUBMITTED
    ref_num = _generate_reference_number(payload.ward_number)

    g = Grievance(
        owner_id=current_user.id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        authority=payload.authority,
        ward_number=payload.ward_number,
        desired_outcome=payload.desired_outcome,
        attachments=payload.attachments,
        status=initial_status,
        reference_number=ref_num,
    )
    db.add(g)
    await db.flush()

    action = "grievance.submitted" if initial_status in (GrievanceStatus.SUBMITTED, GrievanceStatus.SUBMITTED_BY_USER) else "grievance.created"
    db.add(
        GrievanceEvent(
            grievance_id=g.id,
            actor_id=current_user.id,
            action=action,
            metadata_json={
                "reference_number": ref_num,
                "ward_number": payload.ward_number,
                "category": payload.category,
                "status": initial_status.value,
            },
        )
    )
    await db.commit()
    await db.refresh(g)
    return g


# Alias for backward compatibility with existing tests
create_grievance_draft = create_grievance


@router.get("")
async def list_my_grievances(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List grievances owned by the authenticated citizen (strictly isolated)."""
    res = await db.execute(
        select(Grievance)
        .where(Grievance.owner_id == current_user.id, Grievance.is_deleted == False)
        .order_by(Grievance.created_at.desc())
    )
    return res.scalars().all()


@router.get("/admin/queue")
async def list_official_grievance_queue(
    status_filter: Optional[str] = Query(None, alias="status", description="Filter by grievance status"),
    ward_filter: Optional[int] = Query(None, alias="ward_number", description="Filter by ward number"),
    q: Optional[str] = Query(None, description="Search query across title, description, or reference number"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(
        require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)
    ),
):
    """List citizen grievance submissions scoped by ward for officials, or platform-wide for admins."""
    stmt = (
        select(Grievance, User.full_name.label("citizen_name"))
        .join(User, Grievance.owner_id == User.id, isouter=True)
        .where(Grievance.is_deleted == False)
    )

    # Ward Official scoping: strictly restricted to assigned ward
    if current_user.role == UserRole.WARD_OFFICIAL:
        if ward_filter is not None and current_user.ward_number is not None and ward_filter != current_user.ward_number:
            raise ForbiddenException("Ward official cannot access grievances from other wards")
        if current_user.ward_number is not None:
            stmt = stmt.where(Grievance.ward_number == current_user.ward_number)
    elif ward_filter is not None:
        stmt = stmt.where(Grievance.ward_number == ward_filter)

    # Status filter
    if status_filter:
        s_lower = status_filter.lower()
        if s_lower == "submitted":
            stmt = stmt.where(or_(Grievance.status == GrievanceStatus.SUBMITTED, Grievance.status == GrievanceStatus.SUBMITTED_BY_USER, Grievance.status == GrievanceStatus.DRAFT))
        elif s_lower == "under_review":
            stmt = stmt.where(or_(Grievance.status == GrievanceStatus.UNDER_REVIEW, Grievance.status == GrievanceStatus.READY))
        elif s_lower == "resolved":
            stmt = stmt.where(or_(Grievance.status == GrievanceStatus.RESOLVED, Grievance.status == GrievanceStatus.CLOSED))
        else:
            stmt = stmt.where(Grievance.status == status_filter)

    # Search filter
    if q and q.strip():
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Grievance.title.ilike(term),
                Grievance.description.ilike(term),
                Grievance.reference_number.ilike(term),
                Grievance.category.ilike(term),
            )
        )

    stmt = stmt.order_by(Grievance.created_at.desc())
    res = await db.execute(stmt)
    rows = res.all()

    results = []
    for g, citizen_name in rows:
        results.append(
            {
                "id": g.id,
                "owner_id": g.owner_id,
                "category": g.category,
                "authority": g.authority,
                "ward_number": g.ward_number,
                "title": g.title,
                "description": g.description,
                "desired_outcome": g.desired_outcome,
                "attachments": g.attachments,
                "status": g.status,
                "reference_number": g.reference_number,
                "status_notes": g.status_notes,
                "created_at": g.created_at,
                "updated_at": g.updated_at,
                "citizen_name": citizen_name or "Citizen",
            }
        )
    return results


@router.get("/admin/stats", response_model=GrievanceStatsResponse)
async def get_grievance_stats(
    ward_filter: Optional[int] = Query(None, alias="ward_number"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(
        require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)
    ),
):
    """Aggregate grievance statistics for Super Admin and Ward Officials."""
    effective_ward = None
    if current_user.role == UserRole.WARD_OFFICIAL:
        effective_ward = current_user.ward_number
    elif ward_filter is not None:
        effective_ward = ward_filter

    stmt = select(Grievance).where(Grievance.is_deleted == False)
    if effective_ward is not None:
        stmt = stmt.where(Grievance.ward_number == effective_ward)

    res = await db.execute(stmt)
    all_grievances = res.scalars().all()

    total = len(all_grievances)
    submitted = 0
    under_review = 0
    in_progress = 0
    resolved = 0
    rejected = 0
    by_ward: Dict[int, int] = {}

    for g in all_grievances:
        st = g.status
        if st in (GrievanceStatus.SUBMITTED, GrievanceStatus.SUBMITTED_BY_USER, GrievanceStatus.DRAFT, GrievanceStatus.EXPORTED):
            submitted += 1
        elif st in (GrievanceStatus.UNDER_REVIEW, GrievanceStatus.READY):
            under_review += 1
        elif st == GrievanceStatus.IN_PROGRESS:
            in_progress += 1
        elif st in (GrievanceStatus.RESOLVED, GrievanceStatus.CLOSED):
            resolved += 1
        elif st == GrievanceStatus.REJECTED:
            rejected += 1

        w = g.ward_number
        if w is not None:
            by_ward[w] = by_ward.get(w, 0) + 1

    return GrievanceStatsResponse(
        total_count=total,
        submitted_count=submitted,
        under_review_count=under_review,
        in_progress_count=in_progress,
        resolved_count=resolved,
        rejected_count=rejected,
        ward_filter=effective_ward,
        by_ward=by_ward,
    )


@router.patch("/admin/{grievance_id}/status")
async def review_grievance_status(
    grievance_id: str,
    payload: OfficialGrievanceReview,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(
        require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)
    ),
):
    """Allow an authorized official to update grievance status and official response notes."""
    res = await db.execute(
        select(Grievance).where(Grievance.id == grievance_id, Grievance.is_deleted == False)
    )
    g = res.scalar_one_or_none()
    if not g:
        raise NotFoundException("Grievance not found")

    # Strict ward isolation for Ward Officials
    if (
        current_user.role == UserRole.WARD_OFFICIAL
        and current_user.ward_number is not None
        and g.ward_number is not None
        and g.ward_number != current_user.ward_number
    ):
        raise ForbiddenException("Ward official can only review grievances in their assigned ward")

    old_status = g.status
    g.status = payload.status
    if payload.status_notes is not None:
        g.status_notes = payload.status_notes

    # Record audit event
    db.add(
        GrievanceEvent(
            grievance_id=g.id,
            actor_id=current_user.id,
            action=f"grievance.status_{payload.status.value}",
            metadata_json={
                "from_status": old_status.value if hasattr(old_status, "value") else str(old_status),
                "to_status": payload.status.value,
                "notes": payload.status_notes or "",
                "actor_name": current_user.full_name or current_user.username,
                "actor_role": current_user.role.value,
            },
        )
    )
    await db.flush()

    # Create real citizen notification
    try:
        notification_service = NotificationService(db)
        status_label = payload.status.value.replace("_", " ").title()
        await notification_service.create_notification(
            NotificationCreate(
                recipient_id=g.owner_id,
                type=NotificationType.SYSTEM_ALERT,
                target_type="grievance",
                target_id=g.id,
                actor_id=current_user.id,
                group_key=f"grievance:{g.id}:status",
                payload={
                    "title": f"Grievance Status: {status_label}",
                    "message": f"Your grievance '{g.title[:36]}' was marked '{status_label}'. {payload.status_notes or ''}".strip(),
                    "status": payload.status.value,
                    "reference_number": g.reference_number,
                    "actor_name": current_user.full_name or current_user.username,
                },
            )
        )
    except Exception:
        # Notification dispatch should not break status persistence
        pass

    await db.commit()
    await db.refresh(g)
    return g


@router.get("/admin/{grievance_id}")
async def get_official_grievance_detail(
    grievance_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(
        require_role(UserRole.WARD_OFFICIAL, UserRole.MUNICIPALITY_ADMIN, UserRole.SUPER_ADMIN)
    ),
):
    """Retrieve details for a single grievance by authorized ward officials or platform admins."""
    g = await _get_authorized_grievance(db, grievance_id, current_user)
    citizen_name = None
    if g.owner_id:
        user_res = await db.execute(select(User.full_name).where(User.id == g.owner_id))
        citizen_name = user_res.scalar_one_or_none()

    return {
        "id": g.id,
        "owner_id": g.owner_id,
        "category": g.category,
        "authority": g.authority,
        "ward_number": g.ward_number,
        "title": g.title,
        "description": g.description,
        "desired_outcome": g.desired_outcome,
        "attachments": g.attachments,
        "status": g.status,
        "reference_number": g.reference_number,
        "status_notes": g.status_notes,
        "created_at": g.created_at,
        "updated_at": g.updated_at,
        "citizen_name": citizen_name or "Citizen",
    }


@router.get("/{grievance_id}")
async def get_grievance(
    grievance_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve details for a single grievance (strictly restricted to owner)."""
    g = await _get_owned_grievance(db, grievance_id, current_user)
    citizen_name = None
    if g.owner_id:
        user_res = await db.execute(select(User.full_name).where(User.id == g.owner_id))
        citizen_name = user_res.scalar_one_or_none()

    return {
        "id": g.id,
        "owner_id": g.owner_id,
        "category": g.category,
        "authority": g.authority,
        "ward_number": g.ward_number,
        "title": g.title,
        "description": g.description,
        "desired_outcome": g.desired_outcome,
        "attachments": g.attachments,
        "status": g.status,
        "reference_number": g.reference_number,
        "status_notes": g.status_notes,
        "created_at": g.created_at,
        "updated_at": g.updated_at,
        "citizen_name": citizen_name or "Citizen",
    }


@router.get("/{grievance_id}/events")
async def get_grievance_events(
    grievance_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get status and audit history events for a grievance."""
    await _get_authorized_grievance(db, grievance_id, current_user)
    res = await db.execute(
        select(GrievanceEvent)
        .where(GrievanceEvent.grievance_id == grievance_id)
        .order_by(GrievanceEvent.created_at.asc())
    )
    return res.scalars().all()


@router.put("/{grievance_id}")
async def update_grievance(
    grievance_id: str,
    payload: GrievanceUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update grievance by owner. Citizens cannot resolve their own grievance."""
    g = await _get_owned_grievance(db, grievance_id, current_user)

    # Security check: Citizens cannot self-resolve or reject
    if payload.status is not None:
        if current_user.role == UserRole.CITIZEN and payload.status in (
            GrievanceStatus.RESOLVED,
            GrievanceStatus.CLOSED,
            GrievanceStatus.REJECTED,
        ):
            raise ForbiddenException("Citizens cannot resolve or reject their own grievance")

    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(g, k, v)

    db.add(
        GrievanceEvent(
            grievance_id=g.id,
            actor_id=current_user.id,
            action="grievance.updated",
            metadata_json={"updated_fields": list(payload.model_dump(exclude_unset=True).keys())},
        )
    )
    await db.commit()
    await db.refresh(g)
    return g


@router.get("/{grievance_id}/export")
async def export_grievance_text(
    grievance_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Export formatted grievance text representation."""
    g = await _get_owned_grievance(db, grievance_id, current_user)
    g.status = GrievanceStatus.EXPORTED
    db.add(GrievanceEvent(grievance_id=g.id, actor_id=current_user.id, action="grievance.exported"))
    await db.commit()
    await db.refresh(g)
    formatted = (
        f"Subject: {g.title}\n"
        f"To: {g.authority} (Ward {g.ward_number or 'N/A'})\n"
        f"Category: {g.category}\n\n"
        f"{g.description}\n\n"
        f"Desired Outcome: {g.desired_outcome or 'Prompt resolution'}\n"
    )
    return {"grievance_id": g.id, "format": "text", "document": formatted}


@router.post("/{grievance_id}/ai-suggest")
async def ai_suggest_wording(
    grievance_id: str,
    payload: AISuggestRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate wording suggestions with explicit opt-in and PII stripping."""
    if not payload.opt_in:
        raise BadRequestException("Explicit opt_in=true is required for AI wording suggestions")
    g = await _get_owned_grievance(db, grievance_id, current_user)
    sanitized_desc = g.description if payload.include_contact else _strip_pii(g.description)
    suggested = f"[Formal Draft] {sanitized_desc}"
    db.add(GrievanceEvent(grievance_id=g.id, actor_id=current_user.id, action="grievance.ai_suggested"))
    await db.commit()
    return {
        "original": g.description,
        "sanitized_input": sanitized_desc,
        "suggested_wording": suggested,
        "requires_manual_acceptance": True,
    }


@router.post("/{grievance_id}/mark-submitted")
async def mark_submitted_by_user(
    grievance_id: str,
    payload: SubmitMarkRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Set custom reference number."""
    g = await _get_owned_grievance(db, grievance_id, current_user)
    g.status = GrievanceStatus.SUBMITTED_BY_USER
    g.reference_number = payload.reference_number
    db.add(GrievanceEvent(grievance_id=g.id, actor_id=current_user.id, action="grievance.marked_submitted"))
    await db.commit()
    await db.refresh(g)
    return g


@router.delete("/{grievance_id}")
async def delete_grievance(
    grievance_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Soft delete grievance by owner."""
    g = await _get_owned_grievance(db, grievance_id, current_user)
    g.is_deleted = True
    db.add(GrievanceEvent(grievance_id=g.id, actor_id=current_user.id, action="grievance.deleted"))
    await db.commit()
    return {"status": "deleted", "grievance_id": g.id}


class GrievanceImageAnalysis(BaseModel):
    suggested_title: str
    suggested_description: str
    suggested_category: str
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    provider: str = "gemini-3.8-flash"


@router.post("/analyze-image", response_model=GrievanceImageAnalysis)
async def analyze_grievance_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    """Analyze a civic grievance photo using Gemini 3.8 Flash to suggest title, description and category."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise BadRequestException("Only image files (JPEG, PNG, WebP) can be analyzed.")

    file_bytes = await file.read()
    if len(file_bytes) > 10 * 1024 * 1024:
        raise BadRequestException("Image file size exceeds maximum limit of 10MB.")

    instructions = (
        "You are an expert civic governance and municipal issue analysis assistant for Nepal Municipal Ward Offices. "
        "Analyze this civic problem photograph submitted by a citizen for Hello Sarkar grievance reporting. "
        "Identify the visible problem (e.g., road pothole/collapse, water leakage, uncollected garbage/waste dump, "
        "broken street light, clogged drainage/sewage, damaged public utility). "
        "Rules: "
        "1. suggested_title: A concise, formal English title (3-10 words) summarizing the visible issue. "
        "2. suggested_description: An objective, clear factual description (25-60 words) stating ONLY what is visually observed in the photo. "
        "Do NOT invent road names, ward numbers, or speculative causes. "
        "3. suggested_category: Choose the closest matching category strictly from: "
        "['Roads & Public Infrastructure', 'Water Supply & Drainage', 'Electricity & Street Lighting', 'Waste Management & Sanitation', 'Public Health & Safety', 'General Grievance']. "
        "4. confidence: Floating point between 0.5 and 1.0 indicating confidence in identifying the issue. "
        "5. provider: Must be 'gemini-3.8-flash'. "
        "Respond strictly in the requested JSON format."
    )

    try:
        adapter = GeminiAdapter()
        analysis = await adapter.extract_document_data(
            file_bytes=file_bytes,
            mime_type=file.content_type,
            extraction_schema=GrievanceImageAnalysis,
            instructions=instructions,
        )
        return analysis
    except Exception as e:
        logger.warning(f"Gemini image analysis failed or unavailable, using fallback: {e}")
        return GrievanceImageAnalysis(
            suggested_title="Civic Infrastructure Issue Reported",
            suggested_description="A civic issue or infrastructure condition observed on-site as documented in the attached photograph. Field inspection and remedial action by the ward administration are requested.",
            suggested_category="Roads & Public Infrastructure",
            confidence=0.6,
            provider="local_fallback",
        )
