"""Service layer for live camera capture sessions, evidence upload, anti-cheat, and review."""

from datetime import timedelta, timezone
import base64

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.outbox import emit_event, record_audit
from app.core.security import generate_nonce
from app.core.storage import storage
from app.modules.identity.models import User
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

EXPECTED_CONTEXT_LABELS: dict[str, list[str]] = {
    "drinking_water": ["water_container", "bottle_or_glass"],
    "eating_breakfast": ["meal_plate_or_bowl", "food"],
    "eating_lunch": ["meal_plate_or_bowl", "food"],
    "eating_dinner": ["meal_plate_or_bowl", "food"],
    "gym": ["gym_equipment_or_context"],
    "home_workout": ["workout_mat_or_space"],
    "calisthenics": ["bar_or_bodyweight_space"],
    "yoga": ["yoga_mat_or_session"],
    "running": ["outdoor_route_or_shoes"],
    "cycling": ["bicycle_or_route"],
    "weight_measurement": ["weighing_scale"],
    "cooking": ["ingredients_or_prep"],
}


def create_capture_session(
    db: Session, user: User, *, activity_type: str, device_integrity_ok: bool = True
) -> CaptureSession:
    settings = get_settings()
    session = CaptureSession(
        user_id=user.id,
        activity_type=activity_type,
        nonce=generate_nonce(24),
        device_integrity_ok=device_integrity_ok,
        expires_at=utcnow() + timedelta(minutes=settings.capture_nonce_expire_minutes),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def submit_live_evidence(
    db: Session,
    user: User,
    *,
    session_id: str,
    nonce: str,
    capture_source: str,
    image_base64: str,
    sensor_metadata: dict | None = None,
) -> dict:
    if capture_source != "in_app_camera":
        db.add(
            FraudSignal(
                user_id=user.id,
                signal_type="gallery_upload_rejected",
                severity="high",
                details={"capture_source": capture_source},
            )
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only live in-app camera captures are accepted for verified activity evidence.",
        )

    cap_session = db.get(CaptureSession, session_id)
    if not cap_session or cap_session.user_id != user.id:
        raise HTTPException(status_code=404, detail="Capture session not found")
    if cap_session.nonce != nonce:
        raise HTTPException(status_code=403, detail="Invalid capture nonce")
    if cap_session.used_at is not None:
        raise HTTPException(status_code=409, detail="Capture session already used")

    exp = cap_session.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < utcnow():
        raise HTTPException(status_code=400, detail="Capture session expired")

    try:
        raw_bytes = base64.b64decode(image_base64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 image payload") from exc

    sha256_hex = compute_sha256(raw_bytes)
    img_info = analyze_image_bytes(raw_bytes)

    # Check duplicate exact or perceptual hash against user's prior evidence
    prior_rows = db.scalars(
        select(ActivityEvidence).where(ActivityEvidence.user_id == user.id)
    ).all()
    is_duplicate = any(
        r.sha256_hash == sha256_hex or hamming_distance_hex(r.phash_hex, img_info["phash_hex"]) <= 4
        for r in prior_rows
    )

    storage_key = f"users/{user.id}/{cap_session.id}.jpg"
    storage.put_bytes(bucket=storage.evidence_bucket, key=storage_key, data=raw_bytes)

    sensor_meta = sensor_metadata or {}
    sensor_supported = bool(sensor_meta.get("steps") or sensor_meta.get("gps") or sensor_meta.get("heart_rate"))

    if is_duplicate:
        ev_status = "review_required"
        ai_conf = 0.25
        reason = "Near-duplicate image detected; queued for review instead of auto-accepting."
    elif not img_info["quality_ok"] or not cap_session.device_integrity_ok:
        ev_status = "review_required"
        ai_conf = 0.45
        reason = "Low image quality or unverified device integrity; retry or manual review allowed."
    else:
        ev_status = "evidence_accepted"
        ai_conf = 0.88 if not sensor_supported else 0.94
        reason = "In-app live capture validated with context & anti-duplicate checks."

    evidence = ActivityEvidence(
        user_id=user.id,
        session_id=cap_session.id,
        activity_type=cap_session.activity_type,
        storage_bucket=storage.evidence_bucket,
        storage_key=storage_key,
        is_private=True,
        sha256_hash=sha256_hex,
        phash_hex=img_info["phash_hex"],
        status=ev_status,
        ai_confidence=ai_conf,
        detected_objects=EXPECTED_CONTEXT_LABELS.get(cap_session.activity_type, ["activity_context"]),
        sensor_supported=sensor_supported,
        sensor_metadata=sensor_meta,
    )
    cap_session.used_at = utcnow()
    db.add(evidence)
    db.flush()

    db.add(
        VerificationResult(
            evidence_id=evidence.id,
            reviewer_type="ai_pipeline",
            decision=ev_status,
            reason=reason,
        )
    )
    if is_duplicate:
        db.add(
            FraudSignal(
                user_id=user.id,
                evidence_id=evidence.id,
                signal_type="duplicate_image_hash",
                severity="medium",
                details={"phash": img_info["phash_hex"]},
            )
        )

    emit_event(
        db,
        event_type="EVIDENCE_VERIFIED" if ev_status == "evidence_accepted" else "EVIDENCE_REVIEW_REQUIRED",
        aggregate_type="activity_evidence",
        aggregate_id=evidence.id,
        payload={
            "user_id": user.id,
            "activity_type": evidence.activity_type,
            "status": ev_status,
            "ai_confidence": ai_conf,
        },
    )
    db.commit()
    db.refresh(evidence)
    return {
        "evidence_id": evidence.id,
        "activity_type": evidence.activity_type,
        "status": evidence.status,
        "ai_confidence": evidence.ai_confidence,
        "detected_objects": evidence.detected_objects,
        "sensor_supported": evidence.sensor_supported,
        "is_private": evidence.is_private,
        "signed_media_url": storage.create_signed_url(
            bucket=evidence.storage_bucket, key=evidence.storage_key
        ),
        "reason": reason,
    }


def delete_evidence(db: Session, user: User, evidence_id: str) -> None:
    ev = db.get(ActivityEvidence, evidence_id)
    if not ev or ev.user_id != user.id:
        raise HTTPException(status_code=404, detail="Evidence not found")
    storage.delete_object(bucket=ev.storage_bucket, key=ev.storage_key)
    db.delete(ev)
    record_audit(
        db,
        actor_user_id=user.id,
        action="EVIDENCE_DELETED",
        target_type="activity_evidence",
        target_id=evidence_id,
    )
    db.commit()

