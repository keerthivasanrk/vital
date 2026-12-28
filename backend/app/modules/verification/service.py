"""Service layer for live evidence upload, anti-duplicate checks, and capture session facade."""

import base64
import binascii
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.core.storage import storage
from app.modules.identity.models import User
from app.modules.verification.anti_cheat import collect_anti_cheat_findings
from app.modules.verification.capture_sessions import (
    create_capture_session,
    delete_evidence,
    has_integrity_failure_signal,
)
from app.modules.verification.image_checks import (
    analyze_image_bytes,
    compute_sha256,
    hamming_distance_hex,
)
from app.modules.verification.models import (
    ActivityEvidence,
    CaptureSession,
    FraudSignal,
    VerificationResult,
)
from app.modules.verification.quality_policy import evaluate_evidence_decision

__all__ = [
    "create_capture_session",
    "delete_evidence",
    "submit_live_evidence",
]

_ALLOWED_CAPTURE_SOURCES = {"in_app_camera", "attested_camera"}


def _storage_extension(raw_bytes: bytes) -> str:
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if raw_bytes.startswith(b"RIFF") and raw_bytes[8:12] == b"WEBP":
        return "webp"
    return "jpg"


def submit_live_evidence(
    db: Session,
    user: User,
    *,
    session_id: str,
    nonce: str,
    capture_source: str,
    image_base64: str,
    sensor_metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Validate live capture session, inspect real image quality, and store evidence truthfully."""
    if capture_source not in _ALLOWED_CAPTURE_SOURCES:
        db.add(
            FraudSignal(
                user_id=user.id,
                signal_type="gallery_upload_rejected",
                severity="high",
                details={"capture_source": capture_source},
            )
        )
        db.commit()
        raise VitalAppError(
            status_code=400,
            error_code="invalid_capture_source",
            title="Live Capture Required",
            detail="Only live in-app camera captures are accepted for verified activity evidence.",
        )

    cap_session = db.get(CaptureSession, session_id)
    if not cap_session or cap_session.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="capture_session_not_found",
            title="Capture Session Not Found",
            detail="Capture session not found.",
        )
    if cap_session.nonce != nonce:
        raise VitalAppError(
            status_code=403,
            error_code="invalid_capture_nonce",
            title="Invalid Capture Nonce",
            detail="Invalid capture nonce.",
        )
    if cap_session.used_at is not None:
        raise VitalAppError(
            status_code=409,
            error_code="capture_session_used",
            title="Capture Session Already Used",
            detail="Capture session has already been used.",
        )

    exp = ensure_utc(cap_session.expires_at)
    if exp is not None and exp < utcnow():
        raise VitalAppError(
            status_code=400,
            error_code="capture_session_expired",
            title="Capture Session Expired",
            detail="Capture session expired.",
        )

    try:
        raw_bytes = base64.b64decode(image_base64, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise VitalAppError(
            status_code=400,
            error_code="invalid_base64_image",
            title="Invalid Image Payload",
            detail="Invalid base64 image payload.",
        ) from exc

    settings = get_settings()
    sha256_hex = compute_sha256(raw_bytes)
    img_info = analyze_image_bytes(raw_bytes)

    prior_rows = db.scalars(
        select(ActivityEvidence).where(ActivityEvidence.user_id == user.id)
    ).all()
    is_duplicate = any(
        r.sha256_hash == sha256_hex
        or (img_info["valid_image"] and hamming_distance_hex(r.phash_hex, img_info["phash_hex"]) <= 4)
        for r in prior_rows
    )

    storage_key = f"users/{user.id}/{cap_session.id}.{_storage_extension(raw_bytes)}"
    storage.put_bytes(bucket=storage.evidence_bucket, key=storage_key, data=raw_bytes)

    sensor_meta = dict(sensor_metadata or {})
    sensor_supported = bool(
        sensor_meta.get("steps") or sensor_meta.get("gps") or sensor_meta.get("heart_rate")
    )
    integrity_failed = (
        has_integrity_failure_signal(db, user_id=user.id, session_id=cap_session.id)
        or sensor_meta.get("integrity_compromised") is True
        or sensor_meta.get("device_integrity_ok") is False
    )

    decision = evaluate_evidence_decision(
        img_info=img_info,
        is_duplicate=is_duplicate,
        integrity_failed=integrity_failed,
        capture_source=capture_source,
        device_integrity_attested=bool(cap_session.device_integrity_ok),
        sensor_supported=sensor_supported,
        env_name=settings.environment,
        configured_provider=settings.food_provider,
    )
    findings = collect_anti_cheat_findings(
        db, user_id=user.id, activity_type=cap_session.activity_type,
        raw_bytes=raw_bytes, phash_hex=img_info["phash_hex"],
        valid_image=bool(img_info["valid_image"]), sensor_metadata=sensor_meta,
    )
    ev_status, ev_conf, ev_reason = decision.status, decision.ai_confidence, decision.reason
    ev_lb = decision.leaderboard_verified
    ev_metrics = dict(decision.quality_metrics)
    if findings:
        ev_lb = False
        ev_metrics["leaderboard_verified"] = False
        ev_metrics["anti_cheat_flagged"] = True
        if ev_status == "evidence_accepted":
            ev_status, ev_conf, ev_reason = "review_required", min(ev_conf, 0.35), findings[0].reason

    evidence = ActivityEvidence(
        user_id=user.id, session_id=cap_session.id, activity_type=cap_session.activity_type,
        storage_bucket=storage.evidence_bucket, storage_key=storage_key, is_private=True,
        sha256_hash=sha256_hex, phash_hex=img_info["phash_hex"], status=ev_status,
        ai_confidence=ev_conf, detected_objects=[], sensor_supported=sensor_supported,
        sensor_metadata=sensor_meta, is_demo=decision.is_demo,
        provider_name=decision.provider_name, quality_metrics=ev_metrics,
    )
    cap_session.used_at = utcnow()
    db.add(evidence)
    db.flush()

    db.add(VerificationResult(evidence_id=evidence.id, reviewer_type="ai_pipeline", decision=ev_status, reason=ev_reason))
    if is_duplicate:
        db.add(FraudSignal(user_id=user.id, evidence_id=evidence.id, signal_type="duplicate_image_hash", severity="medium", details={"phash": img_info["phash_hex"]}))
    for finding in findings:
        db.add(FraudSignal(user_id=user.id, evidence_id=evidence.id, signal_type=finding.signal_type, severity=finding.severity, details=finding.details))

    emit_event(
        db,
        event_type="EVIDENCE_VERIFIED" if ev_status == "evidence_accepted" else "EVIDENCE_REVIEW_REQUIRED",
        aggregate_type="activity_evidence",
        aggregate_id=evidence.id,
        payload={
            "user_id": user.id, "activity_type": evidence.activity_type, "status": ev_status,
            "ai_confidence": ev_conf, "is_demo": decision.is_demo, "leaderboard_verified": ev_lb,
        },
    )
    db.commit()
    db.refresh(evidence)
    return {
        "evidence_id": evidence.id, "activity_type": evidence.activity_type, "status": evidence.status,
        "ai_confidence": evidence.ai_confidence, "detected_objects": evidence.detected_objects,
        "sensor_supported": evidence.sensor_supported, "is_private": evidence.is_private,
        "is_demo": evidence.is_demo, "provider_name": evidence.provider_name,
        "quality_metrics": evidence.quality_metrics, "leaderboard_verified": ev_lb,
        "signed_media_url": storage.create_signed_url(bucket=evidence.storage_bucket, key=evidence.storage_key),
        "reason": ev_reason, "guidance": ev_reason, "created_at": format_utc_iso(evidence.created_at),
    }
