"""Capture session creation, integrity signal lookups, and evidence deletion."""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.core.security import generate_nonce
from app.core.storage import storage
from app.modules.identity.models import User
from app.modules.verification.models import ActivityEvidence, CaptureSession, FraudSignal


def create_capture_session(
    db: Session,
    user: User,
    *,
    activity_type: str,
    device_integrity_ok: bool | None = None,
    attestation_token: str | None = None,
) -> CaptureSession:
    """Create a short-lived capture nonce session; never trusts bare client integrity booleans."""
    settings = get_settings()
    server_attested = bool(attestation_token and len(attestation_token.strip()) >= 16)
    session = CaptureSession(
        user_id=user.id,
        activity_type=activity_type,
        nonce=generate_nonce(24),
        device_integrity_ok=server_attested,
        expires_at=utcnow() + timedelta(minutes=settings.capture_nonce_expire_minutes),
    )
    db.add(session)
    db.flush()

    if device_integrity_ok is False:
        db.add(
            FraudSignal(
                user_id=user.id,
                signal_type="device_integrity_failed",
                severity="medium",
                details={"session_id": session.id},
            )
        )

    db.commit()
    db.refresh(session)
    return session


def has_integrity_failure_signal(db: Session, *, user_id: str, session_id: str) -> bool:
    """Check whether device integrity failure was flagged for the capture session."""
    signals = db.scalars(
        select(FraudSignal).where(
            FraudSignal.user_id == user_id,
            FraudSignal.signal_type == "device_integrity_failed",
        )
    ).all()
    return any(
        isinstance(sig.details, dict) and sig.details.get("session_id") == session_id
        for sig in signals
    )


def delete_evidence(db: Session, user: User, evidence_id: str) -> None:
    """Delete private evidence object and DB record with an audit log entry."""
    ev = db.get(ActivityEvidence, evidence_id)
    if not ev or ev.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="evidence_not_found",
            title="Evidence Not Found",
            detail="Evidence not found.",
        )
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
