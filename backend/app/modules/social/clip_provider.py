"""Pluggable Clip & Social Media storage abstraction (Local signed storage + Mux adapter)."""

import hashlib
import hmac
import re
from pathlib import PurePosixPath
from typing import Any, Final, Protocol

from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import new_uuid
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.storage import guess_media_type, storage
from app.modules.social.models import PostMedia
from app.modules.social.mux_adapter import (
    ClipUploadDescriptor,
    MuxClipMediaProvider,
    handle_mux_webhook_event,
    verify_mux_webhook_signature,
)

__all__ = [
    "ClipMediaProvider",
    "ClipUploadDescriptor",
    "LocalClipMediaProvider",
    "MuxClipMediaProvider",
    "get_clip_media_provider",
    "handle_mux_webhook_event",
    "verify_mux_webhook_signature",
]

_ALLOWED_CONTENT_TYPES: Final[frozenset[str]] = frozenset(
    {
        "image/jpeg",
        "image/png",
        "image/webp",
        "video/mp4",
        "video/quicktime",
        "video/webm",
        "text/vtt",
    }
)
_SAFE_FILENAME_RE: Final[re.Pattern[str]] = re.compile(r"[^a-zA-Z0-9._-]+")


class ClipMediaProvider(Protocol):
    """Protocol for generating upload targets and signing playback URLs."""

    def create_upload_descriptor(
        self, *, user_id: str, filename: str, content_type: str, media_type: str
    ) -> ClipUploadDescriptor: ...

    def resolve_media_urls(
        self, media: PostMedia, *, expires_seconds: int = 300
    ) -> dict[str, Any]: ...


def _sign_upload_token(user_id: str, storage_key: str, secret_key: str) -> str:
    payload = f"upload:{user_id}:{storage_key}".encode()
    return hmac.new(secret_key.encode("utf-8"), payload, hashlib.sha256).hexdigest()[:24]


def _sanitize_filename(filename: str) -> str:
    base = PurePosixPath(filename.replace("\\", "/")).name
    cleaned = _SAFE_FILENAME_RE.sub("_", base).strip("._")
    return cleaned[:80] or "clip.mp4"


class LocalClipMediaProvider:
    """Stores social images, video clips, thumbnails, and VTT captions in vital-social-public."""

    def create_upload_descriptor(
        self, *, user_id: str, filename: str, content_type: str, media_type: str
    ) -> ClipUploadDescriptor:
        if content_type.lower() not in _ALLOWED_CONTENT_TYPES:
            raise VitalAppError(
                status_code=400,
                error_code="unsupported_media_type",
                title="Unsupported Media Type",
                detail=f"Media content_type '{content_type}' is not supported.",
            )
        safe_name = _sanitize_filename(filename)
        folder = "clips" if media_type == "video" else "posts"
        key = f"{folder}/{user_id}/{new_uuid()}_{safe_name}"
        token = _sign_upload_token(user_id, key, get_settings().secret_key)
        signed_url = storage.create_signed_url(bucket=storage.social_bucket, key=key)
        upload_url = f"/api/v1/social/media/upload?storage_key={key}&upload_token={token}"
        return ClipUploadDescriptor(
            provider="local",
            upload_url=upload_url,
            storage_bucket=storage.social_bucket,
            storage_key=key,
            upload_token=token,
            signed_url=signed_url,
            content_type=content_type,
            media_type=media_type,
            status="ready",
        )

    def save_uploaded_bytes(
        self, *, user_id: str, storage_key: str, upload_token: str | None, data: bytes
    ) -> dict[str, Any]:
        """Validate upload token/ownership and persist media bytes to public social bucket."""
        expected = _sign_upload_token(user_id, storage_key, get_settings().secret_key)
        owns_prefix = storage_key.startswith(f"clips/{user_id}/") or storage_key.startswith(
            f"posts/{user_id}/"
        )
        token_ok = bool(upload_token and hmac.compare_digest(expected, upload_token))
        if not owns_prefix and not token_ok:
            raise VitalAppError(
                status_code=403,
                error_code="invalid_upload_token",
                title="Invalid Upload Token",
                detail="Upload token or storage key prefix check failed.",
            )
        if not data:
            raise VitalAppError(
                status_code=400,
                error_code="empty_media_payload",
                title="Empty Upload",
                detail="Uploaded media payload cannot be empty.",
            )
        storage.put_bytes(bucket=storage.social_bucket, key=storage_key, data=data)
        return {
            "storage_bucket": storage.social_bucket,
            "storage_key": storage_key,
            "signed_url": storage.create_signed_url(bucket=storage.social_bucket, key=storage_key),
            "bytes_written": len(data),
            "content_type": guess_media_type(storage_key),
        }

    def resolve_media_urls(
        self, media: PostMedia, *, expires_seconds: int = 300
    ) -> dict[str, Any]:
        """Return signed playback, thumbnail, and VTT caption URLs for a PostMedia row."""
        if media.storage_bucket == "mux":
            return MuxClipMediaProvider(get_settings()).resolve_media_urls(
                media, expires_seconds=expires_seconds
            )
        bucket = media.storage_bucket or storage.social_bucket
        url = storage.create_signed_url(bucket=bucket, key=media.storage_key, expires_seconds=expires_seconds)
        thumb = (
            storage.create_signed_url(bucket=bucket, key=media.thumbnail_key, expires_seconds=expires_seconds)
            if media.thumbnail_key
            else None
        )
        vtt = (
            storage.create_signed_url(bucket=bucket, key=media.caption_vtt_key, expires_seconds=expires_seconds)
            if media.caption_vtt_key
            else None
        )
        return {
            "id": media.id,
            "media_type": media.media_type,
            "url": url,
            "thumbnail_url": thumb,
            "caption_vtt_url": vtt,
            "duration_seconds": media.duration_seconds,
            "provider_asset_id": media.provider_asset_id,
            "status": media.status,
        }


def get_clip_media_provider(db: Session, settings: Settings | None = None) -> ClipMediaProvider:
    """Resolve active ClipMediaProvider respecting settings and social_clips_external flag."""
    cfg = settings or get_settings()
    if cfg.clip_provider == "mux" and is_enabled(db, "social_clips_external", default=False):
        return MuxClipMediaProvider(cfg)
    return LocalClipMediaProvider()
