from typing import Optional
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.dependencies import get_current_user, get_current_user_optional, get_db
from backend.app.core.exceptions import BadRequestException, ForbiddenException
from backend.app.models.post import PostSourceType
from backend.app.models.user import User, UserRole
from backend.app.schemas.common import MessageResponse
from backend.app.schemas.post import PostCreate, PostResponse, PostUpdate
from backend.app.schemas.reaction import SavedPostToggleResponse
from backend.app.schemas.report import ReportPostRequest, ReportPostResponse
from backend.app.services.post_service import post_service
from backend.app.services.visibility_resolver import visibility_resolver

router = APIRouter()


@router.post("", response_model=PostResponse, status_code=status.HTTP_201_CREATED, include_in_schema=False)
@router.post("/", response_model=PostResponse, status_code=status.HTTP_201_CREATED)
async def create_post(
    post_in: PostCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new post (enforces domain authorization for non-global sources)."""
    actual_source_id = post_in.source_id or post_in.community_id
    if post_in.source_type == PostSourceType.GOVERNMENT_NOTICE:
        if current_user.role not in (
            UserRole.SUPER_ADMIN,
            UserRole.MUNICIPALITY_ADMIN,
            UserRole.WARD_OFFICIAL,
        ):
            raise ForbiddenException("Not authorized to create government notice posts")
    elif post_in.source_type in (PostSourceType.COMMUNITY, PostSourceType.EVENT):
        if not actual_source_id:
            raise BadRequestException(f"source_id is required for {post_in.source_type.value} posts")
        if current_user.role not in (UserRole.SUPER_ADMIN, UserRole.MUNICIPALITY_ADMIN):
            can_access = await visibility_resolver.can_view(
                db=db,
                source_type=post_in.source_type.value,
                source_id=actual_source_id,
                viewer=current_user,
            )
            if not can_access:
                raise ForbiddenException("Not authorized to post to this source")

    from backend.app.models.post import PostVisibility
    if post_in.visibility == PostVisibility.COMMUNITY and not actual_source_id:
        raise BadRequestException("Community-restricted posts must specify a community_id or source_id")
    if post_in.visibility == PostVisibility.WARD and current_user.role == UserRole.CITIZEN:
        if post_in.ward_number is not None and current_user.ward_number is not None and post_in.ward_number != current_user.ward_number:
            raise ForbiddenException("Citizens cannot create posts restricted to another ward")

    post = await post_service.create_post(
        db=db,
        source_type=post_in.source_type,
        source_id=actual_source_id,
        author=current_user,
        payload=post_in,
        system=False,
    )
    return await post_service.format_post(db, post, current_user=current_user)


@router.get("/{post_id}", response_model=PostResponse)
async def get_post(
    post_id: str,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve a single post by ID."""
    return await post_service.get_post(db, post_id, viewer=current_user)


@router.patch("/{post_id}", response_model=PostResponse)
async def update_post(
    post_id: str,
    post_in: PostUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update post content or visibility."""
    post = await post_service.update_post(db, post_id, current_user, post_in)
    return await post_service.format_post(db, post, current_user=current_user)


@router.delete("/{post_id}", response_model=MessageResponse)
async def delete_post(
    post_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Soft delete a post."""
    await post_service.delete_post(db, post_id, current_user)
    return MessageResponse(message="Post deleted successfully")


@router.post("/{post_id}/restore", response_model=PostResponse)
async def restore_post(
    post_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Restore a soft-deleted post."""
    post = await post_service.restore_post(db, post_id, current_user)
    return await post_service.format_post(db, post, current_user=current_user)


@router.post("/{post_id}/save", response_model=SavedPostToggleResponse)
async def toggle_post_save(
    post_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Save or bookmark a post."""
    is_saved = await post_service.save(db, post_id, current_user)
    return SavedPostToggleResponse(isSaved=is_saved)


@router.post("/{post_id}/report", response_model=ReportPostResponse)
async def report_post(
    post_id: str,
    report_in: ReportPostRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Report post for moderation."""
    res = await post_service.report_post(
        db=db,
        post_id=post_id,
        user=current_user,
        reason=report_in.reason,
        details=report_in.details,
    )
    return ReportPostResponse(**res)
