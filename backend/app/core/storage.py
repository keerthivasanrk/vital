"""Object storage abstraction isolating private verification evidence from public social media."""

import hashlib
import hmac
import importlib
import mimetypes
import time
from collections.abc import Mapping
from pathlib import Path
from typing import Protocol

from app.core.config import get_settings
from app.core.errors import VitalAppError


class S3BodyReader(Protocol):
    """Readable stream returned by an S3-compatible get_object response."""

    def read(self) -> bytes: ...


class S3ClientProtocol(Protocol):
    """Minimal S3 client interface satisfied by boto3 or an injected fake client."""

    def put_object(self, *, Bucket: str, Key: str, Body: bytes) -> Mapping[str, str]: ...
    def get_object(self, *, Bucket: str, Key: str) -> Mapping[str, S3BodyReader]: ...
    def delete_object(self, *, Bucket: str, Key: str) -> Mapping[str, str]: ...
    def list_objects_v2(
        self, *, Bucket: str, Prefix: str = ""
    ) -> Mapping[str, list[dict[str, str]]]: ...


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
        self._s3_client: S3ClientProtocol | None = None

    def register_s3_client(self, client: S3ClientProtocol | None) -> None:
        """Attach or clear an S3-compatible client hook for uniform local/S3 storage behavior."""
        self._s3_client = client

    def _active_s3_client(self) -> S3ClientProtocol | None:
        if self._s3_client is not None:
            return self._s3_client
        endpoint = get_settings().s3_endpoint_url
        if not endpoint or not endpoint.strip():
            return None
        try:
            boto3_mod = importlib.import_module("boto3")
        except ImportError:
            return None
        self._s3_client = boto3_mod.client("s3", endpoint_url=endpoint.strip())
        return self._s3_client

    def _validate_bucket(self, bucket: str) -> str:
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
        return clean_bucket

    def _validate_key(self, key: str, *, allow_empty: bool = False) -> str:
        clean_key = key.replace("\\", "/").lstrip("/")
        if (not clean_key and not allow_empty) or "\x00" in clean_key or ":" in clean_key:
            raise VitalAppError(
                status_code=400,
                error_code="invalid_storage_key",
                title="Invalid Storage Key",
                detail="Storage object key is invalid.",
            )
        if clean_key and ".." in Path(clean_key).parts:
            raise VitalAppError(
                status_code=400,
                error_code="path_traversal_blocked",
                title="Invalid Storage Path",
                detail="Path traversal segments are not permitted in storage keys.",
            )
        return clean_key

    def _resolve_target(self, *, bucket: str, key: str) -> tuple[str, Path]:
        clean_bucket = self._validate_bucket(bucket)
        clean_key = self._validate_key(key)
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
        clean_bucket = self._validate_bucket(bucket)
        safe_key, target = self._resolve_target(bucket=clean_bucket, key=key)
        s3 = self._active_s3_client()
        if s3 is not None:
            s3.put_object(Bucket=clean_bucket, Key=safe_key, Body=data)
            return f"s3://{clean_bucket}/{safe_key}"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return f"s3://{clean_bucket}/{safe_key}"

    def read_bytes(self, *, bucket: str, key: str) -> bytes | None:
        clean_bucket = self._validate_bucket(bucket)
        safe_key, target = self._resolve_target(bucket=clean_bucket, key=key)
        s3 = self._active_s3_client()
        if s3 is not None:
            keys = self.list_keys(clean_bucket, safe_key)
            if safe_key not in keys:
                return None
            resp = s3.get_object(Bucket=clean_bucket, Key=safe_key)
            return resp["Body"].read()
        if not target.exists() or not target.is_file():
            return None
        return target.read_bytes()

    def delete_object(self, *, bucket: str, key: str) -> bool:
        clean_bucket = self._validate_bucket(bucket)
        safe_key, target = self._resolve_target(bucket=clean_bucket, key=key)
        s3 = self._active_s3_client()
        if s3 is not None:
            if safe_key not in self.list_keys(clean_bucket, safe_key):
                return False
            s3.delete_object(Bucket=clean_bucket, Key=safe_key)
            return True
        if target.exists() and target.is_file():
            target.unlink()
            return True
        return False

    def list_keys(self, bucket: str, prefix: str = "") -> list[str]:
        """List stored object keys in a bucket matching prefix across local or S3 storage."""
        clean_bucket = self._validate_bucket(bucket)
        clean_prefix = self._validate_key(prefix, allow_empty=True)
        s3 = self._active_s3_client()
        if s3 is not None:
            resp = s3.list_objects_v2(Bucket=clean_bucket, Prefix=clean_prefix)
            contents = resp.get("Contents", [])
            return sorted(
                str(item["Key"]) for item in contents if str(item.get("Key", "")).startswith(clean_prefix)
            )
        base_resolved = self.base_path.resolve()
        bucket_resolved = (base_resolved / clean_bucket).resolve()
        if not bucket_resolved.exists() or not bucket_resolved.is_dir():
            return []
        keys: list[str] = []
        for entry in bucket_resolved.rglob("*"):
            if entry.is_file():
                rel = entry.relative_to(bucket_resolved).as_posix()
                if rel.startswith(clean_prefix):
                    keys.append(rel)
        return sorted(keys)

    def create_signed_url(self, *, bucket: str, key: str, expires_seconds: int = 300) -> str:
        settings = get_settings()
        expires = int(time.time()) + expires_seconds
        payload = f"{bucket}:{key}:{expires}".encode()
        sig = hmac.new(settings.secret_key.encode("utf-8"), payload, hashlib.sha256).hexdigest()[:24]
        return f"/media/{bucket}/{key}?expires={expires}&sig={sig}"


storage = ObjectStorageService()
