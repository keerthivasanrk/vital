"""Climate-aware hydration tracking, evidence validation, and Today mission sync."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, user_local_day_bounds
from app.core.outbox import emit_event
from app.modules.fitness.models import ActivitySession
from app.modules.fitness.planner_service import sync_today_schedule_item
from app.modules.health.models import HealthMeasurement, HealthTarget
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile
from app.modules.nutrition.evidence_validation import validate_nutrition_evidence


def get_hydration_today(
    db: Session,
    user: User,
    *,
    hot_climate: bool = False,
    exercise_minutes: int = 0,
    clinician_limit_ml: int | None = None,
) -> dict[str, Any]:
    """Compute today's personalized hydration target and timeline in user's local timezone."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    today, start_dt, end_dt = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    entries = db.scalars(
        select(ActivitySession)
        .where(
            ActivitySession.user_id == user.id,
            ActivitySession.activity_type == "hydration",
            ActivitySession.recorded_at >= start_dt,
            ActivitySession.recorded_at <= end_dt,
        )
        .order_by(ActivitySession.recorded_at.asc())
    ).all()

    target_row = db.scalar(
        select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
    )
    meas = db.scalar(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == user.id)
        .order_by(desc(HealthMeasurement.recorded_at))
    )
    base_ml = (
        target_row.hydration_ml
        if target_row
        else round((meas.weight_kg if meas and meas.weight_kg is not None else 68.0) * 35.0)
    )
    extra_heat = 350 if hot_climate else 0
    extra_sweat = round((exercise_minutes / 30.0) * 250) if exercise_minutes > 0 else 0
    personalized_target_ml = max(1500, min(4800, base_ml + extra_heat + extra_sweat))
    if clinician_limit_ml is not None:
        personalized_target_ml = clinician_limit_ml

    logged_ml = sum(e.hydration_ml for e in entries)
    return {
        "date": str(today),
        "target_ml": personalized_target_ml,
        "logged_ml": logged_ml,
        "remaining_ml": max(0, personalized_target_ml - logged_ml),
        "basis": (
            "Clinician-specified limit applied."
            if clinician_limit_ml is not None
            else (
                "Personalized from body weight, activity, and "
                f"{'warm climate + ' if hot_climate else ''}training duration."
            )
        ),
        "measurement_disclaimer": (
            "Photo-logged hydration records container presence and user-confirmed volume; it does not prove swallowing."
        ),
        "timeline": [
            {
                "id": e.id,
                "amount_ml": e.hydration_ml,
                "evidence_id": e.evidence_id,
                "verification_label": "Photo Captured" if e.evidence_id else "Self Reported",
                "recorded_at": format_utc_iso(e.recorded_at),
            }
            for e in entries
        ],
    }


def log_hydration_entry(
    db: Session, user: User, *, amount_ml: int, evidence_id: str | None = None
) -> dict[str, Any]:
    """Log hydration (self-reported or evidence-backed) and sync Today's hydration mission."""
    require_health_consent(db, user.id)
    if evidence_id is not None:
        validate_nutrition_evidence(
            db,
            user_id=user.id,
            evidence_id=evidence_id,
            expected_kind="hydration",
            require_accepted=True,
        )

    entry = ActivitySession(
        user_id=user.id,
        activity_type="hydration",
        hydration_ml=amount_ml,
        evidence_id=evidence_id,
    )
    db.add(entry)
    db.flush()

    sync_today_schedule_item(
        db,
        user,
        activity_type="hydration",
        new_status="done",
        details_patch={"hydration_session_id": entry.id, "amount_ml": amount_ml},
        commit=False,
    )
    emit_event(
        db,
        event_type="ACTIVITY_CAPTURED",
        aggregate_type="activity_session",
        aggregate_id=entry.id,
        payload={
            "user_id": user.id,
            "activity_type": "hydration",
            "hydration_ml": amount_ml,
            "evidence_id": evidence_id,
        },
    )
    db.commit()
    db.refresh(entry)
    return {
        "id": entry.id,
        "amount_ml": entry.hydration_ml,
        "evidence_id": entry.evidence_id,
        "verification_label": "Photo Captured" if evidence_id else "Self Reported",
        "recorded_at": format_utc_iso(entry.recorded_at),
    }
