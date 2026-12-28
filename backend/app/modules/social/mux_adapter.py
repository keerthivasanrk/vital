"""Mux Direct Upload adapter, HMAC-SHA256 webhook signature verifier, and webhook handler."""

import hashlib
import hmac
import time
from dataclasses import dataclass
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import new_uuid
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.platform.models import WebhookEvent
from app.modules.social.models import PostMedia


@dataclass(frozen=True, slots=True)
class ClipUploadDescriptor:
    """Client upload instructions and metadata returned for social media uploads."""

    provider: str
    upload_url: str
    storage_bucket: str
    storage_key: str
    upload_token: str
    signed_url: str
    content_type: str
    media_type: str
    status: str
    provider_asset_id: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize upload descriptor to API response dictionary."""
        return {
            "provider": self.provider,
            "upload_url": self.upload_url,
            "storage_bucket": self.storage_bucket,
            "storage_key": self.storage_key,
            "upload_token": self.upload_token,
            "signed_url": self.signed_url,
            "content_type": self.content_type,
            "media_type": self.media_type,
            "status": self.status,
            "provider_asset_id": self.provider_asset_id,
        }


class MuxClipMediaProvider:
    """Mux Direct Upload adapter enabled when clip_provider='mux' and credentials exist."""

    def __init__(self, settings: Settings) -> None:
        if not settings.mux_token_id.strip() or not settings.mux_token_secret.strip():
            raise VitalAppError(
                status_code=503,
                error_code="mux_unconfigured",
                title="Mux Unconfigured",
                detail="Mux credentials are required when clip_provider='mux'.",
            )
        self._token_id = settings.mux_token_id
        self._token_secret = settings.mux_token_secret

    def create_upload_descriptor(
        self, *, user_id: str, filename: str, content_type: str, media_type: str
    ) -> ClipUploadDescriptor:
        _ = user_id, filename
        payload = {"new_asset_settings": {"playback_policy": ["public"]}, "cors_origin": "*"}
        try:
            with httpx.Client(timeout=httpx.Timeout(10.0, connect=5.0)) as client:
                resp = client.post(
                    "https://api.mux.com/video/v1/uploads",
                    auth=(self._token_id, self._token_secret),
                    json=payload,
                )
                resp.raise_for_status()
                data = resp.json().get("data", {})
        except (httpx.HTTPError, ValueError) as exc:
            raise VitalAppError(
                status_code=502,
                error_code="mux_upload_failed",
                title="Mux Upload Initialization Failed",
                detail=f"Mux upload initialization failed: {exc}",
            ) from exc

        upload_id = str(data.get("id") or new_uuid())
        upload_url = str(data.get("url") or "")
        return ClipUploadDescriptor(
            provider="mux",
            upload_url=upload_url,
            storage_bucket="mux",
            storage_key=f"mux/uploads/{upload_id}",
            upload_token="",
            signed_url=upload_url,
            content_type=content_type,
            media_type=media_type,
            status="processing",
            provider_asset_id=upload_id,
        )

    def resolve_media_urls(
        self, media: PostMedia, *, expires_seconds: int = 300
    ) -> dict[str, Any]:
        _ = expires_seconds
        pid = media.provider_asset_id or ""
        return {
            "id": media.id,
            "media_type": media.media_type,
            "url": f"https://stream.mux.com/{pid}.m3u8" if pid else "",
            "thumbnail_url": f"https://image.mux.com/{pid}/thumbnail.jpg" if pid else None,
            "caption_vtt_url": None,
            "duration_seconds": media.duration_seconds,
            "provider_asset_id": pid or None,
            "status": media.status,
        }


def verify_mux_webhook_signature(
    raw_body: bytes,
    signature_header: str,
    webhook_secret: str,
    *,
    now_ts: int | None = None,
    tolerance_seconds: int = 300,
) -> bool:
    """Verify Mux-Signature header (`t=...,v1=...`) using HMAC-SHA256."""
    if not webhook_secret or not signature_header:
        return False
    parts: dict[str, str] = {}
    for segment in signature_header.split(","):
        if "=" in segment:
            k, v = segment.strip().split("=", 1)
            parts[k.strip()] = v.strip()
    ts_raw, sig_v1 = parts.get("t", ""), parts.get("v1", "")
    if not ts_raw.isdigit() or not sig_v1:
        return False
    ref_ts = int(time.time()) if now_ts is None else now_ts
    if abs(ref_ts - int(ts_raw)) > tolerance_seconds:
        return False
    signed_payload = f"{ts_raw}.".encode() + raw_body
    expected = hmac.new(webhook_secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig_v1)


def handle_mux_webhook_event(
    db: Session, *, raw_body: bytes, signature_header: str, payload: dict[str, Any]
) -> dict[str, Any]:
    """Verify Mux webhook HMAC, deduplicate event, and update matching PostMedia status."""
    settings = get_settings()
    if not verify_mux_webhook_signature(raw_body, signature_header, settings.mux_webhook_secret):
        raise VitalAppError(
            status_code=401,
            error_code="invalid_mux_signature",
            title="Invalid Mux Signature",
            detail="Mux webhook signature verification failed.",
        )

    event_id = str(payload.get("id") or hashlib.sha256(raw_body).hexdigest()[:32])
    if db.scalar(select(WebhookEvent).where(WebhookEvent.external_event_id == event_id)):
        return {"status": "already_processed", "event_id": event_id, "updated_media": 0}

    event_type = str(payload.get("type") or "video.asset.ready")
    db.add(
        WebhookEvent(
            provider="mux", external_event_id=event_id, event_type=event_type, payload=payload
        )
    )
    data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
    asset_id = str(data.get("upload_id") or data.get("id") or payload.get("object", {}).get("id") or "")
    updated = 0
    if asset_id:
        matches = db.scalars(select(PostMedia).where(PostMedia.provider_asset_id == asset_id)).all()
        playback_ids = data.get("playback_ids") or []
        playback_id = str(playback_ids[0]["id"]) if playback_ids and isinstance(playback_ids[0], dict) else None
        for media in matches:
            if event_type == "video.asset.errored":
                media.status = "failed"
            elif event_type == "video.asset.ready":
                media.status = "ready"
                if playback_id:
                    media.provider_asset_id = playback_id
                if isinstance(data.get("duration"), (int, float)):
                    media.duration_seconds = float(data["duration"])
            updated += 1

    record_audit(
        db,
        actor_user_id=None,
        action="MUX_WEBHOOK_PROCESSED",
        target_type="webhook_event",
        target_id=event_id,
        details={"event_type": event_type, "updated_media": updated},
    )
    db.commit()
    return {"status": "processed", "event_id": event_id, "updated_media": updated}
