"""Object storage abstraction isolating private verification evidence from public social media."""

import hashlib
import hmac
import mimetypes
import time
from pathlib import Path

from app.core.config import get_settings
from app.core.errors import VitalAppError


def guess_media_type(key: str) -> str:
    """Infer MIME content type from object key, defaulting to application/octet-stream."""
    guessed, _ = mimetypes.guess_type(key)
    return guessed or "application/octet-stream"


class ObjectStorageService:
    """Stores private evidence and public social media separately, generating short-lived signed URLs."""

    def __init__(self, base_dir: str | None = None) -> None:
        settings = get_settings()
        self.base_path = Path(base_dir or settings.local_storage_dir)
        self.evidence_bucket = settings.s3_evidence_bucket
        self.social_bucket = settings.s3_social_bucket

    def _resolve_target(self, *, bucket: str, key: str) -> tuple[str, Path]:
        clean_bucket = bucket.strip()
        if (
            not clean_bucket
            or clean_bucket in {".", ".."}
            or "/" in clean_bucket
            or "\\" in clean_bucket
            or "\x00" in clean_bucket
            or ":" in clean_bucket
        ):
            raise VitalAppError(
                status_code=400,
                error_code="invalid_storage_bucket",
                title="Invalid Storage Bucket",
                detail="Storage bucket name is invalid.",
            )

        clean_key = key.replace("\\", "/").lstrip("/")
        if not clean_key or "\x00" in clean_key or ":" in clean_key:
            raise VitalAppError(
                status_code=400,
                error_code="invalid_storage_key",
                title="Invalid Storage Key",
                detail="Storage object key is invalid.",
            )
        if ".." in Path(clean_key).parts:
            raise VitalAppError(
                status_code=400,
                error_code="path_traversal_blocked",
                title="Invalid Storage Path",
                detail="Path traversal segments are not permitted in storage keys.",
            )

        base_resolved = self.base_path.resolve()
        bucket_resolved = (base_resolved / clean_bucket).resolve()
        target_resolved = (bucket_resolved / clean_key).resolve()
        if not target_resolved.is_relative_to(base_resolved) or not target_resolved.is_relative_to(
            bucket_resolved
        ):
            raise VitalAppError(
                status_code=400,
                error_code="path_traversal_blocked",
                title="Invalid Storage Path",
                detail="Resolved object path escapes storage boundary.",
            )
        return clean_key, target_resolved

    def put_bytes(self, *, bucket: str, key: str, data: bytes) -> str:
        safe_key, target = self._resolve_target(bucket=bucket, key=key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return f"s3://{bucket}/{safe_key}"

    def read_bytes(self, *, bucket: str, key: str) -> bytes | None:
        _, target = self._resolve_target(bucket=bucket, key=key)
        if not target.exists() or not target.is_file():
            return None
        return target.read_bytes()

    def delete_object(self, *, bucket: str, key: str) -> bool:
        _, target = self._resolve_target(bucket=bucket, key=key)
        if target.exists() and target.is_file():
            target.unlink()
            return True
        return False

    def create_signed_url(self, *, bucket: str, key: str, expires_seconds: int = 300) -> str:
        settings = get_settings()
        expires = int(time.time()) + expires_seconds
        payload = f"{bucket}:{key}:{expires}".encode()
        sig = hmac.new(settings.secret_key.encode("utf-8"), payload, hashlib.sha256).hexdigest()[:24]
        return f"/media/{bucket}/{key}?expires={expires}&sig={sig}"


storage = ObjectStorageService()
