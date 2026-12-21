"""API routes for Live Camera Verification sessions, submissions, status, and deletion."""

from typing import Any

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db
from app.core.errors import VitalAppError
from app.core.permissions import get_current_user
from app.core.storage import storage
from app.modules.identity.models import User
from app.modules.verification import service
from app.modules.verification.models import ActivityEvidence, VerificationResult

verification_router = APIRouter(prefix="/verification", tags=["verification"])


class CaptureSessionCreateRequest(BaseModel):
    activity_type: str = Field(min_length=2, max_length=48)
    device_integrity_ok: bool | None = None
    attestation_token: str | None = Field(default=None, max_length=512)


class EvidenceSubmitRequest(BaseModel):
    session_id: str
    nonce: str
    capture_source: str = "in_app_camera"
    image_base64: str = Field(min_length=8)
    sensor_metadata: dict[str, Any] = Field(default_factory=dict)


@verification_router.post("/session", status_code=status.HTTP_201_CREATED)
def start_capture_session(
    payload: CaptureSessionCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    sess = service.create_capture_session(
        db,
        user,
        activity_type=payload.activity_type,
        device_integrity_ok=payload.device_integrity_ok,
        attestation_token=payload.attestation_token,
    )
    return {
        "session_id": sess.id,
        "activity_type": sess.activity_type,
        "nonce": sess.nonce,
        "device_integrity_ok": sess.device_integrity_ok,
        "expires_at": format_utc_iso(sess.expires_at),
        "created_at": format_utc_iso(sess.created_at),
    }


@verification_router.post("/submit", status_code=status.HTTP_201_CREATED)
def submit_evidence(
    payload: EvidenceSubmitRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.submit_live_evidence(
        db,
        user,
        session_id=payload.session_id,
        nonce=payload.nonce,
        capture_source=payload.capture_source,
        image_base64=payload.image_base64,
        sensor_metadata=payload.sensor_metadata,
    )


@verification_router.get("/{evidence_id}/status")
def get_evidence_status(
    evidence_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ev = db.get(ActivityEvidence, evidence_id)
    if not ev or (ev.user_id != user.id and user.role not in {"admin", "moderator"}):
        raise VitalAppError(
            status_code=404,
            error_code="evidence_not_found",
            title="Evidence Not Found",
            detail="Evidence not found.",
        )
    results = db.scalars(
        select(VerificationResult).where(VerificationResult.evidence_id == ev.id)
    ).all()
    qm = ev.quality_metrics or {}
    return {
        "evidence_id": ev.id,
        "activity_type": ev.activity_type,
        "status": ev.status,
        "ai_confidence": ev.ai_confidence,
        "detected_objects": ev.detected_objects,
        "sensor_supported": ev.sensor_supported,
        "is_private": ev.is_private,
        "is_demo": ev.is_demo,
        "provider_name": ev.provider_name,
        "quality_metrics": ev.quality_metrics,
        "leaderboard_verified": bool(qm.get("leaderboard_verified", False)) and not ev.is_demo,
        "signed_media_url": storage.create_signed_url(bucket=ev.storage_bucket, key=ev.storage_key),
        "created_at": format_utc_iso(ev.created_at),
        "history": [
            {
                "decision": r.decision,
                "reviewer_type": r.reviewer_type,
                "reason": r.reason,
                "created_at": format_utc_iso(r.created_at),
            }
            for r in results
        ],
    }


@verification_router.delete("/{evidence_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_evidence(
    evidence_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    service.delete_evidence(db, user, evidence_id)
