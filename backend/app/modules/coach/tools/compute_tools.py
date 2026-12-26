"""Deterministic physiology, nutrition, hydration, and ACSM progression compute tools."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.modules.fitness.models import WorkoutSession
from app.modules.fitness.progression_engine import (
    compute_training_analytics,
    evaluate_double_progression,
)
from app.modules.fitness.recovery_service import get_recovery_overview
from app.modules.fitness.service import get_today_workout_session
from app.modules.health.engine import (
    FORMULA_VERSION,
    calculate_bmi,
    calculate_bmr,
    calculate_hydration_target,
    calculate_nutrition_targets,
    calculate_tdee,
)
from app.modules.health.models import HealthMeasurement, UserGoal
from app.modules.health.screening import screening_age_years
from app.modules.health.service import get_aura_plan
from app.modules.health.target_guardrails import evaluate_user_screening_profile
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.nutrition.hydration import resolve_hydration_target_for_user


def tool_compute_targets(
    db: Session,
    user: User,
    *,
    primary_objective: str | None = None,
    hot_climate: bool = False,
    exercise_minutes: int = 0,
) -> dict[str, Any]:
    """Deterministically compute Health Engine v2 targets (never mutating DB)."""
    aura = get_aura_plan(db, user)
    if aura["no_numbers_mode"]:
        hyd = tool_compute_hydration(
            db, user, hot_climate=hot_climate, exercise_minutes=exercise_minutes
        )
        return {
            "formula_version": FORMULA_VERSION,
            "no_numbers_mode": True,
            "conservative_mode": aura["conservative_mode"],
            "is_qualitative_baseline": True,
            "targets": None,
            "hydration": hyd,
            "explanations": aura["explanations"],
            "source_ids": list(dict.fromkeys([*hyd["source_ids"], "bct-mhealth-2023"])),
        }

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    meas = db.scalar(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == user.id)
        .order_by(desc(HealthMeasurement.recorded_at))
    )
    if meas is None or meas.weight_kg is None or meas.height_cm is None:
        hyd = tool_compute_hydration(
            db, user, hot_climate=hot_climate, exercise_minutes=exercise_minutes
        )
        return {
            "formula_version": FORMULA_VERSION,
            "no_numbers_mode": False,
            "conservative_mode": aura["conservative_mode"],
            "is_qualitative_baseline": True,
            "targets": aura["active_target"],
            "hydration": hyd,
            "explanations": aura["explanations"],
            "source_ids": hyd["source_ids"],
        }

    age_years = screening_age_years(profile)
    country = profile.country if profile else "IN"
    bmi_res = calculate_bmi(
        weight_kg=meas.weight_kg,
        height_cm=meas.height_cm,
        country=country,
        waist_cm=meas.waist_cm,
    )
    _, cons = evaluate_user_screening_profile(
        db,
        user.id,
        age_years=age_years,
        bmi=bmi_res.bmi,
        waist_to_height_ratio=bmi_res.waist_to_height_ratio,
    )
    bmr_res = calculate_bmr(
        weight_kg=meas.weight_kg,
        height_cm=meas.height_cm,
        age_years=age_years,
        biological_sex=profile.biological_sex if profile else None,
        body_fat_pct=meas.body_fat_pct,
        country=country,
    )
    tdee_res = calculate_tdee(bmr_kcal=bmr_res.bmr_kcal, activity_level=meas.activity_level)
    obj = primary_objective
    if obj is None:
        ug = db.scalar(select(UserGoal).where(UserGoal.user_id == user.id, UserGoal.is_active.is_(True)))
        obj = ug.primary_objective if ug is not None else "general_fitness"

    tgt = calculate_nutrition_targets(
        weight_kg=meas.weight_kg,
        bmi=bmi_res.bmi,
        tdee_kcal=tdee_res.tdee_kcal,
        primary_objective=obj,
        biological_sex=profile.biological_sex if profile else None,
        dietary_restrictions=list(prefs.dietary_restrictions or []) if prefs else [],
        country=country,
        conservative_profile=cons,
        dietary_pattern=prefs.dietary_pattern if prefs else None,
    )
    hyd_res = calculate_hydration_target(
        weight_kg=meas.weight_kg,
        hot_climate=hot_climate,
        exercise_minutes=exercise_minutes,
        conservative_profile=cons,
    )
    return {
        "formula_version": FORMULA_VERSION,
        "primary_objective": obj,
        "no_numbers_mode": False,
        "conservative_mode": cons.active,
        "block_deficit": cons.block_deficit,
        "bmr_kcal": bmr_res.bmr_kcal,
        "tdee_kcal": tdee_res.tdee_kcal,
        "bmi": bmi_res.bmi,
        "targets": {
            "calorie_target_kcal": tgt.calorie_target_kcal,
            "calorie_range_min": tgt.calorie_range_min,
            "calorie_range_max": tgt.calorie_range_max,
            "protein_g": tgt.protein_g,
            "carbs_g": tgt.carbs_g,
            "fat_g": tgt.fat_g,
            "fibre_g": tgt.fibre_g,
            "hydration_ml": hyd_res.hydration_ml,
            "daily_steps_target": tgt.daily_steps_target,
            "safety_adjustments": tgt.safety_adjustments,
        },
        "hydration": {
            "target_ml": hyd_res.hydration_ml,
            "hourly_clearance_cap_ml": hyd_res.hourly_clearance_cap_ml,
            "eah_caution_note": hyd_res.eah_caution_note,
        },
        "source_ids": list(dict.fromkeys([*tgt.source_ids, *hyd_res.source_ids])),
    }


def tool_compute_hydration(
    db: Session,
    user: User,
    *,
    hot_climate: bool = False,
    exercise_minutes: int = 0,
    clinician_limit_ml: int | None = None,
) -> dict[str, Any]:
    """Compute personalized hydration target with EAH <= 800 mL/hr pacing caution."""
    hyd_res, target_ml, cons, tz_name = resolve_hydration_target_for_user(
        db,
        user,
        hot_climate=hot_climate,
        exercise_minutes=exercise_minutes,
        clinician_limit_ml=clinician_limit_ml,
    )
    return {
        "formula_version": hyd_res.formula_version,
        "timezone": tz_name,
        "target_ml": target_ml,
        "baseline_ml": hyd_res.baseline_ml,
        "climate_adjustment_ml": hyd_res.climate_adjustment_ml,
        "exercise_adjustment_ml": hyd_res.exercise_adjustment_ml,
        "hourly_clearance_cap_ml": hyd_res.hourly_clearance_cap_ml,
        "eah_caution_note": hyd_res.eah_caution_note,
        "conservative_mode": cons.active,
        "notes": list(hyd_res.notes),
        "source_ids": list(dict.fromkeys([*hyd_res.source_ids, "maughan-bhi-2016"])),
    }


def tool_progress_plan(db: Session, user: User) -> dict[str, Any]:
    """Evaluate ACSM 2-for-2 double progression and readiness deload status."""
    session = get_today_workout_session(db, user)
    if session is None:
        session = db.scalar(
            select(WorkoutSession)
            .where(WorkoutSession.user_id == user.id, WorkoutSession.status != "cancelled")
            .order_by(desc(WorkoutSession.scheduled_date))
        )
    planned = list(session.planned_exercises or []) if session else []
    recs = evaluate_double_progression(db, user.id, planned) if planned else []
    rec_overview = get_recovery_overview(db, user)
    readiness = rec_overview["today_readiness"]
    analytics = compute_training_analytics(db, user.id, days=7)
    return {
        "session_id": session.id if session else None,
        "session_title": session.title if session else None,
        "progression_recommendations": recs,
        "suggest_deload": bool(readiness and readiness["band"] == "recover"),
        "today_readiness": readiness,
        "weekly_set_volume": analytics["weekly_set_volume"],
        "source_ids": ["acsm-progression-2009", "acsm-rt-2026"],
    }
