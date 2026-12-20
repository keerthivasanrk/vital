"""Service layer for Health measurements, deterministic recalculation, goals, and progress."""

from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.outbox import emit_event
from app.modules.health.engine import (
    FORMULA_VERSION,
    arbitrate_objectives,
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
    UserGoalHistory,
)
from app.modules.health.schemas import GoalCreateRequest, GoalUpdateRequest, MeasurementCreateRequest
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.identity.service import calculate_age_years


def record_measurement_and_recalculate(
    db: Session, user: User, payload: MeasurementCreateRequest
) -> dict:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if not profile:
        raise HTTPException(status_code=404, detail="User profile not found")

    height_cm = payload.height_cm or profile.height_cm
    if not height_cm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="height_cm is required when not already stored in user profile",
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

    age_years = calculate_age_years(profile.date_of_birth) if profile.date_of_birth else 25
    metrics, target = _recompute_metrics_and_targets(
        db=db,
        user=user,
        profile=profile,
        prefs=prefs,
        measurement=measurement,
        age_years=age_years,
    )
    db.commit()
    return {"measurement_id": measurement.id, "metrics": metrics, "targets": target}


def _recompute_metrics_and_targets(
    *,
    db: Session,
    user: User,
    profile: UserProfile,
    prefs: UserPreference | None,
    measurement: HealthMeasurement,
    age_years: int,
) -> tuple[dict, dict]:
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
    tdee_res = calculate_tdee(bmr_kcal=bmr_res.bmr_kcal, activity_level=measurement.activity_level)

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

    # Deactivate prior targets
    prior_targets = db.scalars(
        select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
    ).all()
    for pt in prior_targets:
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


def create_or_replace_goal(db: Session, user: User, payload: GoalCreateRequest) -> UserGoal:
    primary, secondary, notes = arbitrate_objectives(
        payload.primary_objective, payload.secondary_objectives
    )
    existing_active = db.scalars(
        select(UserGoal).where(UserGoal.user_id == user.id, UserGoal.is_active.is_(True))
    ).all()
    for old in existing_active:
        old.is_active = False
        db.add(
            UserGoalHistory(
                user_id=user.id,
                goal_id=old.id,
                snapshot={
                    "primary_objective": old.primary_objective,
                    "secondary_objectives": old.secondary_objectives,
                    "goal_weight_kg": old.goal_weight_kg,
                },
            )
        )

    goal = UserGoal(
        user_id=user.id,
        primary_objective=primary,
        secondary_objectives=secondary,
        goal_weight_kg=payload.goal_weight_kg,
        experience_level=payload.experience_level,
        conflict_resolution_notes=notes,
        is_active=True,
    )
    db.add(goal)
    db.flush()

    emit_event(
        db,
        event_type="GOAL_CREATED",
        aggregate_type="user_goal",
        aggregate_id=goal.id,
        payload={"user_id": user.id, "primary_objective": primary, "secondary_objectives": secondary},
    )
    recalculate_for_user(db, user, commit=False)
    db.commit()
    db.refresh(goal)
    return goal


def update_goal(db: Session, user: User, goal_id: str, payload: GoalUpdateRequest) -> UserGoal:
    goal = db.get(UserGoal, goal_id)
    if not goal or goal.user_id != user.id:
        raise HTTPException(status_code=404, detail="Goal not found")

    primary_in = payload.primary_objective or goal.primary_objective
    secondary_in = (
        payload.secondary_objectives
        if payload.secondary_objectives is not None
        else goal.secondary_objectives
    )
    primary, secondary, notes = arbitrate_objectives(primary_in, secondary_in)
    goal.primary_objective = primary
    goal.secondary_objectives = secondary
    goal.conflict_resolution_notes = notes
    if payload.goal_weight_kg is not None:
        goal.goal_weight_kg = payload.goal_weight_kg
    if payload.experience_level is not None:
        goal.experience_level = payload.experience_level

    recalculate_for_user(db, user, commit=False)
    db.commit()
    db.refresh(goal)
    return goal


def recalculate_for_user(db: Session, user: User, *, commit: bool = True) -> dict | None:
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
    age_years = calculate_age_years(profile.date_of_birth) if profile.date_of_birth else 25
    metrics, targets = _recompute_metrics_and_targets(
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


def get_health_overview(db: Session, user: User) -> dict:
    meas = db.scalar(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == user.id)
        .order_by(desc(HealthMeasurement.recorded_at))
    )
    metric = db.scalar(
        select(HealthMetric)
        .where(HealthMetric.user_id == user.id)
        .order_by(desc(HealthMetric.calculated_at))
    )
    goal = db.scalar(
        select(UserGoal).where(UserGoal.user_id == user.id, UserGoal.is_active.is_(True))
    )
    target = db.scalar(
        select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
    )
    return {
        "formula_version": FORMULA_VERSION,
        "latest_measurement": (
            {
                "id": meas.id,
                "weight_kg": meas.weight_kg,
                "height_cm": meas.height_cm,
                "waist_cm": meas.waist_cm,
                "body_fat_pct": meas.body_fat_pct,
                "muscle_mass_kg": meas.muscle_mass_kg,
                "activity_level": meas.activity_level,
                "is_clinical_measured": meas.is_clinical_measured,
                "recorded_at": meas.recorded_at,
            }
            if meas
            else None
        ),
        "latest_metrics": (
            {
                "bmi": metric.bmi,
                "bmi_category": metric.bmi_category,
                "waist_to_height_ratio": metric.waist_to_height_ratio,
                "bmr_kcal": metric.bmr_kcal,
                "bmr_equation": metric.bmr_equation,
                "tdee_kcal": metric.tdee_kcal,
                "safety_notes": metric.safety_notes,
                "is_estimated": metric.is_estimated,
                "calculated_at": metric.calculated_at,
            }
            if metric
            else None
        ),
        "active_goal": (
            {
                "id": goal.id,
                "primary_objective": goal.primary_objective,
                "secondary_objectives": goal.secondary_objectives,
                "goal_weight_kg": goal.goal_weight_kg,
                "experience_level": goal.experience_level,
                "conflict_resolution_notes": goal.conflict_resolution_notes,
            }
            if goal
            else None
        ),
        "active_targets": (
            {
                "calorie_target_kcal": target.calorie_target_kcal,
                "protein_g": target.protein_g,
                "carbs_g": target.carbs_g,
                "fat_g": target.fat_g,
                "fibre_g": target.fibre_g,
                "hydration_ml": target.hydration_ml,
                "daily_steps_target": target.daily_steps_target,
                "micronutrient_targets": target.micronutrient_targets,
                "safety_adjustments": target.safety_adjustments,
            }
            if target
            else None
        ),
    }


def get_progress_history(db: Session, user: User, window_days: int = 30) -> dict:
    cutoff = utcnow() - timedelta(days=window_days)
    rows = db.scalars(
        select(ProgressRecord)
        .where(ProgressRecord.user_id == user.id, ProgressRecord.recorded_at >= cutoff)
        .order_by(ProgressRecord.recorded_at.asc())
    ).all()

    weights = [r.metric_value for r in rows if r.metric_name == "weight_kg"]
    waists = [r.metric_value for r in rows if r.metric_name == "waist_cm"]
    return {
        "window_days": window_days,
        "records": [
            {
                "metric_name": r.metric_name,
                "metric_value": r.metric_value,
                "unit": r.unit,
                "is_estimated": r.is_estimated,
                "recorded_at": r.recorded_at,
            }
            for r in rows
        ],
        "weight_delta_kg": round(weights[-1] - weights[0], 2) if len(weights) >= 2 else None,
        "waist_delta_cm": round(waists[-1] - waists[0], 2) if len(waists) >= 2 else None,
        "recorded_at_latest": rows[-1].recorded_at if rows else None,
    }


def customize_health_targets(
    db: Session,
    user: User,
    *,
    calorie_target_kcal: int | None = None,
    protein_g: int | None = None,
    carbs_g: int | None = None,
    fat_g: int | None = None,
    hydration_ml: int | None = None,
    daily_steps_target: int | None = None,
) -> dict:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    current = db.scalar(
        select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
    )
    sex = (profile.biological_sex or "").lower() if profile else ""
    floor_kcal = 1500 if sex == "male" else 1200 if sex == "female" else 1350

    warnings: list[str] = []
    base_kcal = current.calorie_target_kcal if current else 2000
    next_kcal = calorie_target_kcal if calorie_target_kcal is not None else base_kcal
    if next_kcal < floor_kcal:
        next_kcal = floor_kcal
        warnings.append(
            f"Calorie target clamped to minimum safe adult floor ({floor_kcal} kcal/day)."
        )

    next_p = protein_g if protein_g is not None else (current.protein_g if current else 120)
    next_c = carbs_g if carbs_g is not None else (current.carbs_g if current else 220)
    next_f = fat_g if fat_g is not None else (current.fat_g if current else 65)
    next_h = hydration_ml if hydration_ml is not None else (current.hydration_ml if current else 2500)
    next_steps = (
        daily_steps_target
        if daily_steps_target is not None
        else (current.daily_steps_target if current else 8000)
    )

    if current:
        current.is_active = False
    new_target = HealthTarget(
        user_id=user.id,
        formula_version=f"{FORMULA_VERSION}-custom",
        calorie_target_kcal=next_kcal,
        protein_g=next_p,
        carbs_g=next_c,
        fat_g=next_f,
        fibre_g=current.fibre_g if current else 30,
        hydration_ml=next_h,
        daily_steps_target=next_steps,
        micronutrient_targets=current.micronutrient_targets if current else {},
        safety_adjustments=warnings,
        is_active=True,
    )
    db.add(new_target)
    db.commit()
    return {
        "calorie_target_kcal": new_target.calorie_target_kcal,
        "protein_g": new_target.protein_g,
        "carbs_g": new_target.carbs_g,
        "fat_g": new_target.fat_g,
        "hydration_ml": new_target.hydration_ml,
        "daily_steps_target": new_target.daily_steps_target,
        "safety_adjustments": warnings,
    }

