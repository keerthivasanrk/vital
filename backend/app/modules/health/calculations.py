"""Deterministic measurement ingestion and health metric/target recalculation."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.health.engine import (
    FORMULA_VERSION,
    calculate_bmi,
    calculate_bmr,
    calculate_nutrition_targets,
    calculate_tdee,
)
from app.modules.health.models import (
    HealthMeasurement,
    HealthMetric,
    HealthTarget,
    ProgressRecord,
    UserGoal,
)
from app.modules.health.schemas import MeasurementCreateRequest
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.identity.service import calculate_age_years


def recompute_metrics_and_targets(
    *,
    db: Session,
    user: User,
    profile: UserProfile,
    prefs: UserPreference | None,
    measurement: HealthMeasurement,
    age_years: int,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Deterministically compute BMI, BMR, TDEE, and guarded nutrition targets."""
    bmi_res = calculate_bmi(
        weight_kg=measurement.weight_kg,
        height_cm=measurement.height_cm,
        country=profile.country,
        waist_cm=measurement.waist_cm,
        muscle_mass_kg=measurement.muscle_mass_kg,
        body_fat_pct=measurement.body_fat_pct,
    )
    bmr_res = calculate_bmr(
        weight_kg=measurement.weight_kg,
        height_cm=measurement.height_cm,
        age_years=age_years,
        biological_sex=profile.biological_sex,
        body_fat_pct=measurement.body_fat_pct,
    )
    tdee_res = calculate_tdee(
        bmr_kcal=bmr_res.bmr_kcal, activity_level=measurement.activity_level
    )

    metric_row = HealthMetric(
        user_id=user.id,
        source_measurement_id=measurement.id,
        formula_version=FORMULA_VERSION,
        bmi=bmi_res.bmi,
        bmi_category=bmi_res.category,
        waist_to_height_ratio=bmi_res.waist_to_height_ratio,
        bmr_kcal=bmr_res.bmr_kcal,
        bmr_equation=bmr_res.equation,
        tdee_kcal=tdee_res.tdee_kcal,
        activity_factor=tdee_res.activity_factor,
        safety_notes=bmi_res.safety_notes + bmr_res.notes,
        is_estimated=True,
    )
    db.add(metric_row)

    active_goal = db.scalar(
        select(UserGoal).where(UserGoal.user_id == user.id, UserGoal.is_active.is_(True))
    )
    primary_obj = active_goal.primary_objective if active_goal else "general_fitness"

    for pt in db.scalars(
        select(HealthTarget).where(
            HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True)
        )
    ).all():
        pt.is_active = False

    target_res = calculate_nutrition_targets(
        weight_kg=measurement.weight_kg,
        bmi=bmi_res.bmi,
        tdee_kcal=tdee_res.tdee_kcal,
        primary_objective=primary_obj,
        biological_sex=profile.biological_sex,
        dietary_restrictions=prefs.dietary_restrictions if prefs else None,
    )
    target_row = HealthTarget(
        user_id=user.id,
        formula_version=FORMULA_VERSION,
        calorie_target_kcal=target_res.calorie_target_kcal,
        protein_g=target_res.protein_g,
        carbs_g=target_res.carbs_g,
        fat_g=target_res.fat_g,
        fibre_g=target_res.fibre_g,
        hydration_ml=target_res.hydration_ml,
        daily_steps_target=target_res.daily_steps_target,
        micronutrient_targets=target_res.micronutrients,
        safety_adjustments=target_res.safety_adjustments,
        is_active=True,
    )
    db.add(target_row)
    db.flush()

    emit_event(
        db,
        event_type="HEALTH_TARGET_UPDATED",
        aggregate_type="health_target",
        aggregate_id=target_row.id,
        payload={
            "user_id": user.id,
            "calorie_target_kcal": target_row.calorie_target_kcal,
            "protein_g": target_row.protein_g,
            "formula_version": FORMULA_VERSION,
        },
    )

    return (
        {
            "id": metric_row.id,
            "formula_version": metric_row.formula_version,
            "bmi": metric_row.bmi,
            "bmi_category": metric_row.bmi_category,
            "waist_to_height_ratio": metric_row.waist_to_height_ratio,
            "bmr_kcal": metric_row.bmr_kcal,
            "bmr_equation": metric_row.bmr_equation,
            "tdee_kcal": metric_row.tdee_kcal,
            "safety_notes": metric_row.safety_notes,
            "is_estimated": metric_row.is_estimated,
        },
        {
            "id": target_row.id,
            "calorie_target_kcal": target_row.calorie_target_kcal,
            "protein_g": target_row.protein_g,
            "carbs_g": target_row.carbs_g,
            "fat_g": target_row.fat_g,
            "fibre_g": target_row.fibre_g,
            "hydration_ml": target_row.hydration_ml,
            "daily_steps_target": target_row.daily_steps_target,
            "micronutrient_targets": target_row.micronutrient_targets,
            "safety_adjustments": target_row.safety_adjustments,
        },
    )


def record_measurement_and_recalculate(
    db: Session, user: User, payload: MeasurementCreateRequest
) -> dict[str, Any]:
    """Record body measurement and recalculate BMI/BMR/TDEE/targets deterministically."""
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
    if not height_cm:
        raise VitalAppError(
            status_code=400,
            error_code="height_required",
            title="Height Required",
            detail="height_cm is required when not already stored in user profile.",
        )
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
        is_clinical_measured=payload.is_clinical_measured,
        body_measurements=payload.body_measurements,
    )
    db.add(measurement)
    db.flush()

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
