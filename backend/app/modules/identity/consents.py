"""DPDP consent persistence, retrieval, and health-processing guard."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.identity.models import User, UserConsent
from app.modules.identity.schemas import ConsentUpdateRequest


def require_health_consent(db: Session, user_id: str) -> None:
    """Block health/nutrition/fitness/coach writes when health_data_processing consent is withdrawn."""
    consent = db.scalar(
        select(UserConsent).where(
            UserConsent.user_id == user_id,
            UserConsent.consent_type == "health_data_processing",
        )
    )
    if consent is not None and not consent.granted:
        raise VitalAppError(
            status_code=403,
            error_code="health_consent_withdrawn",
            title="Health Data Consent Withdrawn",
            detail=(
                "Your health data processing consent was withdrawn. "
                "Re-enable 'health_data_processing' consent in Account Centre to log or update health data."
            ),
        )


def list_user_consents(db: Session, user_id: str) -> list[dict[str, Any]]:
    """List all DPDP consent records for a user with UTC ISO-8601 timestamps."""
    rows = db.scalars(select(UserConsent).where(UserConsent.user_id == user_id)).all()
    return [
        {
            "consent_type": r.consent_type,
            "policy_version": r.policy_version,
            "granted": r.granted,
            "granted_at": format_utc_iso(r.granted_at),
            "revoked_at": format_utc_iso(r.revoked_at),
        }
        for r in rows
    ]


def upsert_consent(db: Session, user: User, req: ConsentUpdateRequest) -> UserConsent:
    """Create or update a granular DPDP consent record and write an audit log entry."""
    existing = db.scalar(
        select(UserConsent).where(
            UserConsent.user_id == user.id,
            UserConsent.consent_type == req.consent_type,
        )
    )
    now = utcnow()
    if existing:
        existing.policy_version = req.policy_version
        existing.granted = req.granted
        if req.granted:
            existing.granted_at = now
            existing.revoked_at = None
        else:
            existing.revoked_at = now
        consent = existing
    else:
        consent = UserConsent(
            user_id=user.id,
            consent_type=req.consent_type,
            policy_version=req.policy_version,
            granted=req.granted,
            revoked_at=None if req.granted else now,
        )
        db.add(consent)

    record_audit(
        db,
        actor_user_id=user.id,
        action="CONSENT_UPDATED",
        target_type="user_consent",
        target_id=req.consent_type,
        details={"granted": req.granted, "policy_version": req.policy_version},
    )
    db.commit()
    db.refresh(consent)
    return consent
