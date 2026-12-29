"""Granular, revocable Coach Pass ConsentGrant service."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import timedelta
from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import emit_event, record_audit
from app.modules.identity.models import User
from app.modules.marketplace.models import ConsentGrant, Enrollment

ALLOWED_CONSENT_SCOPES: Final[frozenset[str]] = frozenset(
    {"meals", "workouts", "measurements", "checkins"}
)


def is_grant_active(grant: ConsentGrant | None) -> bool:
    """Return True only when grant is active, unrevoked, non-empty, and unexpired."""
    if grant is None or grant.status != "active" or grant.revoked_at is not None:
        return False
    if not grant.allowed_scopes_json:
        return False
    exp = ensure_utc(grant.expires_at)
    return exp is None or exp > utcnow()


def serialize_consent_grant(grant: ConsentGrant) -> dict[str, Any]:
    """Serialize ConsentGrant with canonical boolean `granted` and active scopes."""
    active = is_grant_active(grant)
    scopes = [s for s in (grant.allowed_scopes_json or []) if s in ALLOWED_CONSENT_SCOPES] if active else []
    return {
        "id": grant.id,
        "client_user_id": grant.client_user_id,
        "coach_id": grant.coach_id,
        "enrollment_id": grant.enrollment_id,
        "granted": active,
        "scopes": scopes,
        "allowed_scopes_json": scopes,
        "include_body_metrics": bool(grant.include_body_metrics) if active else False,
        "status": grant.status,
        "granted_at": format_utc_iso(grant.granted_at),
        "expires_at": format_utc_iso(grant.expires_at),
        "revoked_at": format_utc_iso(grant.revoked_at),
        "updated_at": format_utc_iso(grant.updated_at),
    }


def grant_or_update_consent(
    db: Session,
    client_user: User,
    enrollment_id: str,
    *,
    scopes: Sequence[str],
    granted: bool,
    duration_days: int = 30,
    include_body_metrics: bool | None = None,
) -> dict[str, Any]:
    """Create or update scoped, time-bound Coach Pass consent for an active enrollment."""
    enrollment = db.get(Enrollment, enrollment_id)
    if enrollment is None or enrollment.client_user_id != client_user.id:
        raise VitalAppError(
            status_code=404,
            error_code="enrollment_not_found",
            title="Enrollment Not Found",
            detail="Enrollment not found for this user.",
        )
    if enrollment.status not in {"active", "completed"} or enrollment.coach_id is None:
        raise VitalAppError(
            status_code=409,
            error_code="enrollment_not_active",
            title="Enrollment Not Active",
            detail="Activate enrollment before sharing coaching data.",
        )

    clean_scopes = list(dict.fromkeys(s.strip().lower() for s in scopes if s.strip()))
    invalid = [s for s in clean_scopes if s not in ALLOWED_CONSENT_SCOPES]
    if invalid:
        raise VitalAppError(
            status_code=422,
            error_code="invalid_consent_scope",
            title="Invalid Consent Scope",
            detail=f"Unsupported consent scope(s): {', '.join(invalid)}.",
        )
    if granted and not clean_scopes:
        raise VitalAppError(
            status_code=422,
            error_code="consent_scopes_required",
            title="Consent Scopes Required",
            detail="Select at least one scope (meals, workouts, measurements, checkins) when granting access.",
        )

    grant = db.scalar(select(ConsentGrant).where(ConsentGrant.enrollment_id == enrollment.id))
    now = utcnow()
    if grant is None:
        grant = ConsentGrant(
            client_user_id=client_user.id,
            coach_id=enrollment.coach_id,
            enrollment_id=enrollment.id,
        )
        db.add(grant)

    if granted:
        grant.allowed_scopes_json = clean_scopes
        grant.include_body_metrics = bool(
            include_body_metrics if include_body_metrics is not None else ("measurements" in clean_scopes)
        )
        grant.status = "active"
        grant.granted_at = now
        grant.expires_at = now + timedelta(days=duration_days)
        grant.revoked_at = None
    else:
        grant.allowed_scopes_json = []
        grant.include_body_metrics = False
        grant.status = "revoked"
        grant.revoked_at = now

    db.flush()
    record_audit(
        db,
        actor_user_id=client_user.id,
        action="COACH_CONSENT_GRANT_UPDATED",
        target_type="consent_grant",
        target_id=grant.id,
        details={
            "enrollment_id": enrollment.id,
            "coach_id": enrollment.coach_id,
            "granted": granted,
            "scopes": clean_scopes if granted else [],
            "duration_days": duration_days,
        },
    )
    emit_event(
        db,
        event_type="COACH_CONSENT_GRANT_UPDATED",
        aggregate_type="consent_grant",
        aggregate_id=grant.id,
        payload={"enrollment_id": enrollment.id, "granted": granted, "scopes": clean_scopes if granted else []},
    )
    db.commit()
    db.refresh(grant)
    return serialize_consent_grant(grant)


def revoke_consent_grant(db: Session, client_user: User, grant_id: str) -> dict[str, Any]:
    """1-tap immediate revocation of Coach Pass data sharing."""
    grant = db.get(ConsentGrant, grant_id)
    if grant is None or grant.client_user_id != client_user.id:
        raise VitalAppError(
            status_code=404,
            error_code="consent_grant_not_found",
            title="Consent Grant Not Found",
            detail="Consent grant not found for this user.",
        )

    grant.status = "revoked"
    grant.revoked_at = utcnow()
    grant.allowed_scopes_json = []
    grant.include_body_metrics = False
    record_audit(
        db,
        actor_user_id=client_user.id,
        action="COACH_CONSENT_REVOKED",
        target_type="consent_grant",
        target_id=grant.id,
        details={"enrollment_id": grant.enrollment_id, "coach_id": grant.coach_id},
    )
    emit_event(
        db,
        event_type="COACH_CONSENT_REVOKED",
        aggregate_type="consent_grant",
        aggregate_id=grant.id,
        payload={"enrollment_id": grant.enrollment_id, "coach_id": grant.coach_id},
    )
    db.commit()
    db.refresh(grant)
    return serialize_consent_grant(grant)


def get_active_consent_grant(
    db: Session, *, coach_id: str, enrollment_id: str
) -> tuple[Enrollment, ConsentGrant]:
    """Verify enrollment belongs to coach and has an active, unrevoked, unexpired ConsentGrant."""
    enrollment = db.get(Enrollment, enrollment_id)
    if enrollment is None or enrollment.coach_id != coach_id:
        raise VitalAppError(
            status_code=404,
            error_code="enrollment_not_found",
            title="Client Enrollment Not Found",
            detail="Enrollment not found for this coach.",
        )
    if enrollment.status not in {"active", "completed"}:
        raise VitalAppError(
            status_code=403,
            error_code="enrollment_not_active",
            title="Enrollment Not Active",
            detail="Client enrollment is not active.",
        )
    grant = db.scalar(select(ConsentGrant).where(ConsentGrant.enrollment_id == enrollment.id))
    if not is_grant_active(grant) or grant is None:
        raise VitalAppError(
            status_code=403,
            error_code="consent_grant_required",
            title="Client Consent Grant Required",
            detail="Client has not granted active scope consent for this enrollment.",
        )
    return enrollment, grant
