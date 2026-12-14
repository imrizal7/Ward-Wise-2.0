"""Secure File Storage Service, Backends, Policy Registry, and Test Fakes (Contract v1)."""

import hashlib
import hmac
import io
import os
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, Optional, Protocol, Set, Tuple
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.config import settings
from backend.app.core.exceptions import BadRequestException, ForbiddenException, NotFoundException
from backend.app.models.stored_file import StoredFile, StoredFileStatus


@dataclass(frozen=True)
class StoredObject:
    id: str
    key: str
    size: int
    sha256: str
    content_type: str
    purpose: str = "general"
    owner_id: Optional[str] = None


def sniff_mime_type(data: bytes) -> Optional[str]:
    """Sniff MIME type from magic bytes (never trust filename extension alone)."""
    if len(data) < 4:
        return None
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and len(data) >= 12 and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    return None


EXT_FOR_MIME = {
    "application/pdf": ".pdf",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
}


@dataclass
class StoragePolicy:
    purpose: str
    allowed_mimes: Set[str]
    max_size_bytes: int
    auth_check: Optional[Callable[[Any, Optional[StoredFile]], Awaitable[bool]]] = None


class StoragePolicyRegistry:
    """Purpose-based policy registry so domain modules register rules without P1 importing them."""

    def __init__(self) -> None:
        self._policies: Dict[str, StoragePolicy] = {
            "avatar": StoragePolicy(
                purpose="avatar",
                allowed_mimes={"image/png", "image/jpeg", "image/webp"},
                max_size_bytes=5 * 1024 * 1024,
            ),
            "post_media": StoragePolicy(
                purpose="post_media",
                allowed_mimes={"image/png", "image/jpeg", "image/webp", "image/gif"},
                max_size_bytes=10 * 1024 * 1024,
            ),
            "notice_document": StoragePolicy(
                purpose="notice_document",
                allowed_mimes={"application/pdf", "image/png", "image/jpeg"},
                max_size_bytes=20 * 1024 * 1024,
            ),
            "general": StoragePolicy(
                purpose="general",
                allowed_mimes={"application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif"},
                max_size_bytes=settings.MAX_UPLOAD_SIZE_BYTES,
            ),
        }

    def register(
        self,
        purpose: str,
        allowed_mimes: Set[str],
        max_size_bytes: int,
        auth_check: Optional[Callable[[Any, Optional[StoredFile]], Awaitable[bool]]] = None,
    ) -> None:
        self._policies[purpose] = StoragePolicy(
            purpose=purpose,
            allowed_mimes=allowed_mimes,
            max_size_bytes=max_size_bytes,
            auth_check=auth_check,
        )

    def get(self, purpose: str) -> StoragePolicy:
        return self._policies.get(purpose, self._policies["general"])


storage_policy_registry = StoragePolicyRegistry()


class StorageBackend(Protocol):
    async def put_bytes(self, key: str, data: bytes, content_type: str) -> None: ...
    async def get_stream(self, key: str) -> io.BytesIO: ...
    async def delete(self, key: str) -> bool: ...
    async def exists(self, key: str) -> bool: ...
    def signed_url(self, key: str, expiry_seconds: int = 300) -> str: ...


class LocalStorageBackend:
    """Local filesystem storage backend with path traversal protection and HMAC signed URLs."""

    def __init__(self, base_dir: str, secret_key: str = settings.SECRET_KEY) -> None:
        self.base_path = Path(base_dir).resolve()
        self.base_path.mkdir(parents=True, exist_ok=True)
        self.secret_key = secret_key.encode("utf-8")

    def _safe_path(self, key: str) -> Path:
        if ".." in key or key.startswith("/") or key.startswith("\\"):
            raise BadRequestException("Invalid storage key: path traversal detected")
        target = (self.base_path / key).resolve()
        if not str(target).startswith(str(self.base_path)):
            raise BadRequestException("Invalid storage key: escapes base directory")
        return target

    async def put_bytes(self, key: str, data: bytes, content_type: str) -> None:
        target = self._safe_path(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    async def get_stream(self, key: str) -> io.BytesIO:
        target = self._safe_path(key)
        if not target.exists():
            raise NotFoundException(f"Stored object not found: {key}")
        return io.BytesIO(target.read_bytes())

    async def delete(self, key: str) -> bool:
        target = self._safe_path(key)
        if target.exists():
            target.unlink()
            return True
        return False

    async def exists(self, key: str) -> bool:
        target = self._safe_path(key)
        return target.exists()

    def signed_url(self, key: str, expiry_seconds: int = 300) -> str:
        expires = int(time.time()) + expiry_seconds
        msg = f"{key}:{expires}".encode("utf-8")
        sig = hmac.new(self.secret_key, msg, hashlib.sha256).hexdigest()
        return f"/api/v1/storage/download/{key}?expires={expires}&sig={sig}"

    def verify_signed_url(self, key: str, expires: int, sig: str) -> bool:
        if int(time.time()) > expires:
            return False
        msg = f"{key}:{expires}".encode("utf-8")
        expected = hmac.new(self.secret_key, msg, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, sig)


class S3StorageBackend:
    """Private-by-default S3-compatible storage backend."""

    def __init__(
        self,
        bucket: str = settings.S3_BUCKET,
        endpoint_url: str = settings.S3_ENDPOINT_URL,
        access_key: str = settings.S3_ACCESS_KEY,
        secret_key: str = settings.S3_SECRET_KEY,
        region: str = settings.S3_REGION,
    ) -> None:
        self.bucket = bucket
        self.endpoint_url = endpoint_url or None
        self.access_key = access_key
        self.secret_key = secret_key
        self.region = region

    def _client(self) -> Any:
        try:
            import boto3
        except ImportError as exc:
            raise RuntimeError("boto3 is required for S3StorageBackend") from exc
        return boto3.client(
            "s3",
            endpoint_url=self.endpoint_url,
            aws_access_key_id=self.access_key,
            aws_secret_access_key=self.secret_key,
            region_name=self.region,
        )

    async def put_bytes(self, key: str, data: bytes, content_type: str) -> None:
        client = self._client()
        client.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=data,
            ContentType=content_type,
            ACL="private",
        )

    async def get_stream(self, key: str) -> io.BytesIO:
        client = self._client()
        resp = client.get_object(Bucket=self.bucket, Key=key)
        return io.BytesIO(resp["Body"].read())

    async def delete(self, key: str) -> bool:
        client = self._client()
        client.delete_object(Bucket=self.bucket, Key=key)
        return True

    async def exists(self, key: str) -> bool:
        client = self._client()
        try:
            client.head_object(Bucket=self.bucket, Key=key)
            return True
        except Exception:
            return False

    def signed_url(self, key: str, expiry_seconds: int = 300) -> str:
        client = self._client()
        return client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": key},
            ExpiresIn=expiry_seconds,
        )


class InMemoryStorage:
    """In-memory StorageService fake for unit/integration tests."""

    def __init__(self) -> None:
        self._blobs: Dict[str, Tuple[bytes, str]] = {}
        self._records: Dict[str, StoredObject] = {}

    async def put(
        self,
        stream: Any,
        filename: str,
        content_type: str,
        owner_id: str,
        purpose: str = "general",
    ) -> StoredObject:
        data = stream.read() if hasattr(stream, "read") else bytes(stream)
        sniffed = sniff_mime_type(data) or content_type
        policy = storage_policy_registry.get(purpose)
        if sniffed not in policy.allowed_mimes:
            raise BadRequestException(f"Unsupported MIME type '{sniffed}' for purpose '{purpose}'")
        if len(data) > policy.max_size_bytes:
            raise BadRequestException(f"File exceeds max size of {policy.max_size_bytes} bytes")
        sha = hashlib.sha256(data).hexdigest()
        ext = EXT_FOR_MIME.get(sniffed, "")
        key = f"{purpose}/{uuid.uuid4().hex}{ext}"
        obj = StoredObject(
            id=str(uuid.uuid4()),
            key=key,
            size=len(data),
            sha256=sha,
            content_type=sniffed,
            purpose=purpose,
            owner_id=owner_id,
        )
        self._blobs[key] = (data, sniffed)
        self._records[key] = obj
        return obj

    async def get_stream(self, key: str) -> io.BytesIO:
        if key not in self._blobs:
            raise NotFoundException(f"Object not found: {key}")
        return io.BytesIO(self._blobs[key][0])

    async def delete(self, key: str) -> bool:
        self._records.pop(key, None)
        return self._blobs.pop(key, None) is not None

    async def exists(self, key: str) -> bool:
        return key in self._blobs

    def signed_url(self, key: str, expiry_seconds: int = 300) -> str:
        return f"memory://{key}?expires={int(time.time()) + expiry_seconds}"


class StorageService:
    """Production StorageService with MIME sniffing, policy checks, AV hook, and DB tracking."""

    def __init__(
        self,
        db: Optional[AsyncSession] = None,
        backend: Optional[StorageBackend] = None,
        antivirus_scanner: Optional[Callable[[bytes], Awaitable[bool]]] = None,
    ) -> None:
        self.db = db
        if backend is not None:
            self.backend = backend
        elif settings.STORAGE_BACKEND == "s3":
            self.backend = S3StorageBackend()
        else:
            self.backend = LocalStorageBackend(settings.UPLOAD_DIR)
        self.antivirus_scanner = antivirus_scanner

    async def put(
        self,
        stream: Any,
        filename: str,
        content_type: str,
        owner_id: str,
        purpose: str = "general",
        actor: Optional[Any] = None,
    ) -> StoredObject:
        data = stream.read() if hasattr(stream, "read") else bytes(stream)
        if not data:
            raise BadRequestException("Cannot upload empty file")

        policy = storage_policy_registry.get(purpose)
        if policy.auth_check and actor is not None:
            allowed = await policy.auth_check(actor, None)
            if not allowed:
                raise ForbiddenException(f"Not authorized to upload for purpose '{purpose}'")

        if len(data) > policy.max_size_bytes:
            raise BadRequestException(
                f"File size {len(data)} exceeds limit of {policy.max_size_bytes} bytes for '{purpose}'"
            )

        sniffed = sniff_mime_type(data)
        if not sniffed:
            raise BadRequestException("Could not verify file MIME type from content")
        if sniffed not in policy.allowed_mimes:
            raise BadRequestException(f"MIME type '{sniffed}' is not allowed for '{purpose}'")

        if self.antivirus_scanner:
            clean = await self.antivirus_scanner(data)
            if not clean:
                raise BadRequestException("File failed antivirus scan")

        sha = hashlib.sha256(data).hexdigest()
        ext = EXT_FOR_MIME.get(sniffed, "")
        # Random key; original filename is never used as a filesystem path
        key = f"{purpose}/{uuid.uuid4().hex}{ext}"

        await self.backend.put_bytes(key, data, sniffed)

        file_id = str(uuid.uuid4())
        if self.db is not None:
            record = StoredFile(
                id=file_id,
                owner_id=owner_id,
                purpose=purpose,
                key=key,
                size=len(data),
                sha256=sha,
                content_type=sniffed,
                status=StoredFileStatus.ACTIVE,
            )
            self.db.add(record)
            await self.db.flush()

        return StoredObject(
            id=file_id,
            key=key,
            size=len(data),
            sha256=sha,
            content_type=sniffed,
            purpose=purpose,
            owner_id=owner_id,
        )

    async def get_stream(self, key: str, actor: Optional[Any] = None) -> io.BytesIO:
        if self.db is not None:
            res = await self.db.execute(select(StoredFile).where(StoredFile.key == key))
            record = res.scalar_one_or_none()
            if record:
                policy = storage_policy_registry.get(record.purpose)
                if policy.auth_check and actor is not None:
                    if not await policy.auth_check(actor, record):
                        raise ForbiddenException("Not authorized to access this file")
        return await self.backend.get_stream(key)

    async def delete(self, key: str) -> bool:
        if self.db is not None:
            res = await self.db.execute(select(StoredFile).where(StoredFile.key == key))
            record = res.scalar_one_or_none()
            if record:
                record.status = StoredFileStatus.DELETED
                record.deleted_at = datetime.now(timezone.utc)
                await self.db.flush()
        return await self.backend.delete(key)

    async def exists(self, key: str) -> bool:
        return await self.backend.exists(key)

    def signed_url(self, key: str, expiry_seconds: int = 300) -> str:
        return self.backend.signed_url(key, expiry_seconds=expiry_seconds)

    def verify_signed_url(self, key: str, expires: int, sig: str) -> bool:
        if hasattr(self.backend, "verify_signed_url"):
            return self.backend.verify_signed_url(key, expires, sig)
        return True

    async def cleanup_orphaned_uploads(self, older_than_hours: int = 24) -> int:
        """Delete orphaned uploads older than threshold."""
        if self.db is None:
            return 0
        cutoff = datetime.now(timezone.utc) - timedelta(hours=older_than_hours)
        stmt = select(StoredFile).where(
            StoredFile.status == StoredFileStatus.ORPHANED,
            StoredFile.created_at < cutoff,
        )
        res = await self.db.execute(stmt)
        count = 0
        for record in res.scalars().all():
            await self.backend.delete(record.key)
            record.status = StoredFileStatus.DELETED
            record.deleted_at = datetime.now(timezone.utc)
            count += 1
        await self.db.flush()
        return count
