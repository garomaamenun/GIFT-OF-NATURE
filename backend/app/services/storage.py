"""Cloudflare R2 S3-compatible object storage service (PLACEHOLDER MODE).

Cloudflare R2 credentials are currently left as placeholders while PDF/object
uploads are commented out. Once R2_* environment variables are configured in
backend/.env and `materials` is uncommented in app/api/v1/router.py, live
S3-compatible uploads, deletions, and short-lived presigned URLs work as-is.

All credentials remain strictly server-side. Objects are private by default and
served via short-lived presigned URLs (or R2_PUBLIC_BASE_URL if explicitly configured).
"""

from typing import Protocol
from urllib.parse import quote

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.logging import get_logger
from app.models.entities import StorageCleanupTask

logger = get_logger("app.storage")


class StorageBackend(Protocol):
    def upload_bytes(self, object_key: str, data: bytes, content_type: str) -> None: ...
    def delete_object(self, object_key: str) -> None: ...
    def get_access_url(
        self,
        object_key: str,
        *,
        filename: str | None = None,
        inline: bool = True,
        expires_in: int | None = None,
    ) -> str: ...
    def get_public_image_url(self, object_key: str | None) -> str | None: ...


class R2StorageService:
    def __init__(self) -> None:
        self._client = None

    def _get_client(self):
        settings = get_settings()
        if not settings.r2_configured:
            raise AppError(
                "Cloudflare R2 object storage is not configured on this server.",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                code="STORAGE_NOT_CONFIGURED",
            )
        if self._client is None:
            self._client = boto3.client(
                "s3",
                endpoint_url=settings.effective_r2_endpoint_url,
                aws_access_key_id=settings.r2_access_key_id,
                aws_secret_access_key=settings.r2_secret_access_key,
                region_name="auto",
                config=Config(
                    signature_version="s3v4",
                    s3={"addressing_style": "path"},
                    retries={"max_attempts": 2, "mode": "standard"},
                ),
            )
        return self._client

    def upload_bytes(self, object_key: str, data: bytes, content_type: str) -> None:
        settings = get_settings()
        client = self._get_client()
        try:
            client.put_object(
                Bucket=settings.r2_bucket_name,
                Key=object_key,
                Body=data,
                ContentType=content_type,
            )
        except (BotoCoreError, ClientError) as exc:
            logger.error("R2 upload failed for key=%s: %s", object_key, type(exc).__name__)
            raise AppError(
                "Failed to upload file to storage. Please try again.",
                status_code=status.HTTP_502_BAD_GATEWAY,
                code="STORAGE_UPLOAD_FAILED",
            ) from exc

    def delete_object(self, object_key: str) -> None:
        settings = get_settings()
        client = self._get_client()
        try:
            client.delete_object(Bucket=settings.r2_bucket_name, Key=object_key)
        except (BotoCoreError, ClientError) as exc:
            logger.error("R2 delete failed for key=%s: %s", object_key, type(exc).__name__)
            raise AppError(
                "Failed to delete file from storage.",
                status_code=status.HTTP_502_BAD_GATEWAY,
                code="STORAGE_DELETE_FAILED",
            ) from exc

    def get_access_url(
        self,
        object_key: str,
        *,
        filename: str | None = None,
        inline: bool = True,
        expires_in: int | None = None,
    ) -> str:
        settings = get_settings()
        if settings.r2_public_base_url and inline and not filename:
            return f"{settings.r2_public_base_url.rstrip('/')}/{object_key.lstrip('/')}"

        client = self._get_client()
        params: dict[str, str] = {
            "Bucket": settings.r2_bucket_name,
            "Key": object_key,
        }
        if filename:
            disposition = "inline" if inline else "attachment"
            encoded = quote(filename)
            params["ResponseContentDisposition"] = (
                f'{disposition}; filename="{filename}"; filename*=UTF-8\'\'{encoded}'
            )
        try:
            return client.generate_presigned_url(
                "get_object",
                Params=params,
                ExpiresIn=expires_in or settings.r2_signed_url_expire_seconds,
            )
        except (BotoCoreError, ClientError) as exc:
            logger.error("R2 signed URL failed for key=%s: %s", object_key, type(exc).__name__)
            raise AppError(
                "Could not generate a file download link right now.",
                status_code=status.HTTP_502_BAD_GATEWAY,
                code="STORAGE_URL_FAILED",
            ) from exc

    def get_public_image_url(self, object_key: str | None) -> str | None:
        if not object_key:
            return None
        settings = get_settings()
        if settings.r2_public_base_url:
            return f"{settings.r2_public_base_url.rstrip('/')}/{object_key.lstrip('/')}"
        if not settings.r2_configured:
            return None
        try:
            return self.get_access_url(object_key, inline=True)
        except AppError:
            return None


_storage_service: StorageBackend = R2StorageService()


def get_storage_service() -> StorageBackend:
    return _storage_service


def set_storage_service(service: StorageBackend) -> None:
    """Allow dependency replacement in tests."""
    global _storage_service
    _storage_service = service


def safe_delete_object(db: Session, object_key: str | None, reason: str) -> bool:
    """Attempt immediate deletion from storage; enqueue cleanup task on failure."""
    if not object_key:
        return True
    storage = get_storage_service()
    try:
        storage.delete_object(object_key)
        return True
    except Exception as exc:
        logger.warning("Queuing orphan R2 cleanup for key=%s (%s)", object_key, reason)
        task = StorageCleanupTask(
            object_key=object_key,
            reason=reason,
            attempts=1,
            last_error=type(exc).__name__,
        )
        db.add(task)
        try:
            db.commit()
        except Exception:
            db.rollback()
        return False
