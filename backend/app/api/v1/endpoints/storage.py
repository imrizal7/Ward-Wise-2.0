from fastapi import APIRouter, Depends, File, UploadFile, status, Query
from fastapi.responses import FileResponse
from backend.app.core.dependencies import get_current_user
from backend.app.core.exceptions import ForbiddenException, NotFoundException
from backend.app.core.storage import storage_service
from backend.app.models.user import User
from backend.app.schemas.storage import FileUploadResponse
from backend.app.services.storage_service import StorageService

router = APIRouter()


@router.post("/upload", response_model=FileUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    """Upload media file (image or pdf) to shared storage."""
    file_info = await storage_service.save_file(file)
    return FileUploadResponse(
        filename=file_info["filename"],
        originalName=file_info["original_name"],
        url=file_info["url"],
        size=file_info["size"],
        contentType=file_info["content_type"],
    )


@router.get("/download/{key:path}")
async def download_signed_file(
    key: str,
    expires: int = Query(...),
    sig: str = Query(...),
):
    """Download a file with verified signed URL."""
    svc = StorageService()
    if not svc.verify_signed_url(key, expires, sig):
        raise ForbiddenException("Invalid or expired download signature")
    file_path = svc.backend._safe_path(key)
    if not file_path.exists():
        raise NotFoundException(f"File '{key}' not found")
    return FileResponse(path=str(file_path))
