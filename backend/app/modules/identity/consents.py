"""DPDP consent catalog, persistence, retrieval, and health-processing guard."""

from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.identity.models import User, UserConsent
from app.modules.identity.schemas import ConsentUpdateRequest

CORE_DPDP_CONSENT_TYPE: Final[str] = "health_data_processing"
OPTIONAL_DPDP_CONSENT_TYPES: Final[tuple[str, ...]] = (
    "photo_analysis",
    "ai_personalization",
    "sensor_health_sync",
    "analytics_telemetry",
    "marketing_updates",
    "coach_data_sharing",
)
DPDP_CONSENT_CATALOG: Final[tuple[dict[str, Any], ...]] = (
    {
        "consent_type": CORE_DPDP_CONSENT_TYPE,
        "required": True,
        "policy_version": "2025.1",
    },
    *(
        {"consent_type": ctype, "required": False, "policy_version": "2025.1"}
        for ctype in OPTIONAL_DPDP_CONSENT_TYPES
    ),
)
_CATALOG_TYPES: Final[frozenset[str]] = frozenset(
    entry["consent_type"] for entry in DPDP_CONSENT_CATALOG
)


def require_health_consent(db: Session, user_id: str) -> None:
    """Block health/nutrition/fitness/coach writes when health_data_processing consent is withdrawn."""
    consent = db.scalar(
        select(UserConsent).where(
            UserConsent.user_id == user_id,
            UserConsent.consent_type == CORE_DPDP_CONSENT_TYPE,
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


def require_consent(db: Session, user_id: str, consent_type: str) -> None:
    """Require an explicit granted DPDP consent record for an optional/gated capability."""
    consent = db.scalar(
        select(UserConsent).where(
            UserConsent.user_id == user_id,
            UserConsent.consent_type == consent_type,
        )
    )
    if consent is None or not consent.granted:
        raise VitalAppError(
            status_code=403,
            error_code="consent_required",
            title="Consent Required",
            detail=(
                f"Explicit '{consent_type}' DPDP consent is required before using this feature. "
                "Enable it in Account Centre / Privacy Consents."
            ),
        )


def list_user_consents(db: Session, user_id: str) -> list[dict[str, Any]]:
    """List DPDP consent records with unticked (False) defaults for unconfigured optional types."""
    rows = db.scalars(select(UserConsent).where(UserConsent.user_id == user_id)).all()
    by_type = {r.consent_type: r for r in rows}
    out: list[dict[str, Any]] = []
    for entry in DPDP_CONSENT_CATALOG:
        ctype = str(entry["consent_type"])
        row = by_type.get(ctype)
        if row is not None:
            out.append(
                {
                    "consent_type": row.consent_type,
                    "policy_version": row.policy_version,
                    "granted": row.granted,
                    "required": bool(entry["required"]),
                    "granted_at": format_utc_iso(row.granted_at),
                    "revoked_at": format_utc_iso(row.revoked_at),
                }
            )
        else:
            out.append(
                {
                    "consent_type": ctype,
                    "policy_version": str(entry["policy_version"]),
                    "granted": False,
                    "required": bool(entry["required"]),
                    "granted_at": None,
                    "revoked_at": None,
                }
            )
    for row in rows:
        if row.consent_type not in _CATALOG_TYPES:
            out.append(
                {
                    "consent_type": row.consent_type,
                    "policy_version": row.policy_version,
                    "granted": row.granted,
                    "required": False,
                    "granted_at": format_utc_iso(row.granted_at),
                    "revoked_at": format_utc_iso(row.revoked_at),
                }
            )
    return out


def upsert_consent(
    db: Session, user: User, req: ConsentUpdateRequest, *, commit: bool = True
) -> UserConsent:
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
    if commit:
        db.commit()
        db.refresh(consent)
    else:
        db.flush()
    return consent
