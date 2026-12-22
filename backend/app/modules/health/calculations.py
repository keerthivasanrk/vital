"""Deterministic measurement ingestion and health metric/target recalculation."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.health.models import (
    HealthMeasurement,
    HealthTarget,
    ProgressRecord,
    UserGoal,
)
from app.modules.health.schemas import MeasurementCreateRequest
from app.modules.health.target_builder import (
    persist_numeric_metrics_and_target,
    persist_qualitative_target,
)
from app.modules.health.target_guardrails import evaluate_user_screening_profile
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserPreference, UserProfile, UserSettings
from app.modules.identity.service import calculate_age_years


def recompute_metrics_and_targets(
    *,
    db: Session,
    user: User,
    profile: UserProfile,
    prefs: UserPreference | None,
    measurement: HealthMeasurement,
    age_years: int,
) -> tuple[dict[str, Any] | None, dict[str, Any]]:
    """Deterministically compute Engine v2 metrics and targets (numeric or qualitative)."""
    active_goal = db.scalar(
        select(UserGoal).where(UserGoal.user_id == user.id, UserGoal.is_active.is_(True))
    )
    primary_obj = active_goal.primary_objective if active_goal else "general_fitness"
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    no_numbers_mode = bool(settings and settings.no_numbers_mode)

    for prev in db.scalars(
        select(HealthTarget).where(
            HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True)
        )
    ).all():
        prev.is_active = False

    if measurement.weight_kg is None or measurement.height_cm is None:
        _, cons = evaluate_user_screening_profile(db, user.id, age_years=age_years)
        return persist_qualitative_target(
            db,
            user=user,
            profile=profile,
            no_numbers_mode=no_numbers_mode,
            primary_objective=primary_obj,
            cons=cons,
        )

    return persist_numeric_metrics_and_target(
        db,
        user=user,
        profile=profile,
        prefs=prefs,
        measurement=measurement,
        weight_kg=measurement.weight_kg,
        height_cm=measurement.height_cm,
        age_years=age_years,
        no_numbers_mode=no_numbers_mode,
        primary_objective=primary_obj,
    )


def record_measurement_and_recalculate(
    db: Session, user: User, payload: MeasurementCreateRequest
) -> dict[str, Any]:
    """Record body measurement (supporting skipped weight/height) and recalculate targets."""
    require_health_consent(db, user.id)
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if not profile:
        raise VitalAppError(
            status_code=404,
            error_code="profile_not_found",
            title="Profile Not Found",
            detail="User profile not found.",
        )

    height_cm = payload.height_cm or profile.height_cm
    if payload.height_cm and profile.height_cm != payload.height_cm:
        profile.height_cm = payload.height_cm

    measurement = HealthMeasurement(
        user_id=user.id,
        weight_kg=payload.weight_kg,
        height_cm=height_cm,
        waist_cm=payload.waist_cm,
        body_fat_pct=payload.body_fat_pct,
        muscle_mass_kg=payload.muscle_mass_kg,
        activity_level=payload.activity_level,
        measurement_source="skipped" if payload.weight_kg is None else "self_reported",
        is_clinical_measured=payload.is_clinical_measured,
        body_measurements=payload.body_measurements,
    )
    db.add(measurement)
    db.flush()

    if payload.weight_kg is not None:
        db.add(
            ProgressRecord(
                user_id=user.id,
                metric_name="weight_kg",
                metric_value=payload.weight_kg,
                unit="kg",
                is_estimated=not payload.is_clinical_measured,
            )
        )
    if payload.waist_cm is not None:
        db.add(
            ProgressRecord(
                user_id=user.id,
                metric_name="waist_cm",
                metric_value=payload.waist_cm,
                unit="cm",
                is_estimated=not payload.is_clinical_measured,
            )
        )

    age_years = (
        calculate_age_years(profile.date_of_birth, timezone_name=profile.timezone)
        if profile.date_of_birth
        else 25
    )
    metrics, target = recompute_metrics_and_targets(
        db=db,
        user=user,
        profile=profile,
        prefs=prefs,
        measurement=measurement,
        age_years=age_years,
    )
    db.commit()
    return {"measurement_id": measurement.id, "metrics": metrics, "targets": target}


def recalculate_for_user(
    db: Session, user: User, *, commit: bool = True
) -> dict[str, Any] | None:
    """Recompute active health metrics and targets from the user's latest measurement."""
    require_health_consent(db, user.id)
    latest_measurement = db.scalar(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == user.id)
        .order_by(desc(HealthMeasurement.recorded_at))
    )
    if not latest_measurement:
        return None
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if not profile:
        return None
    age_years = (
        calculate_age_years(profile.date_of_birth, timezone_name=profile.timezone)
        if profile.date_of_birth
        else 25
    )
    metrics, targets = recompute_metrics_and_targets(
        db=db,
        user=user,
        profile=profile,
        prefs=prefs,
        measurement=latest_measurement,
        age_years=age_years,
    )
    if commit:
        db.commit()
    return {"metrics": metrics, "targets": targets}
