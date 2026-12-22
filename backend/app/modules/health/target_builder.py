"""Engine v2 metric & target persistence builders for numeric and qualitative paths."""

from dataclasses import asdict
from typing import Any

from sqlalchemy.orm import Session

from app.core.outbox import emit_event
from app.modules.health.engine import (
    FORMULA_VERSION,
    ConservativeProfile,
    build_aura_plan_explanations,
    build_qualitative_explanations,
    calculate_activity_and_sleep_targets,
    calculate_bmi,
    calculate_bmr,
    calculate_hydration_target,
    calculate_nutrition_targets,
    calculate_qualitative_body_baseline,
    calculate_tdee,
    select_micronutrient_reference,
)
from app.modules.health.models import HealthMeasurement, HealthMetric, HealthTarget
from app.modules.health.target_guardrails import (
    evaluate_user_screening_profile,
    serialize_metric_row,
    serialize_target_row,
)
from app.modules.identity.models import User, UserPreference, UserProfile


def _emit_target_event(db: Session, user_id: str, target_row: HealthTarget, *, qualitative: bool) -> None:
    emit_event(
        db,
        event_type="HEALTH_TARGET_UPDATED",
        aggregate_type="health_target",
        aggregate_id=target_row.id,
        payload={
            "user_id": user_id,
            "calorie_target_kcal": target_row.calorie_target_kcal,
            "protein_g": target_row.protein_g,
            "qualitative": qualitative,
            "formula_version": FORMULA_VERSION,
        },
    )


def persist_qualitative_target(
    db: Session,
    *,
    user: User,
    profile: UserProfile,
    no_numbers_mode: bool,
    primary_objective: str,
    cons: ConservativeProfile,
) -> tuple[None, dict[str, Any]]:
    """Persist qualitative baseline target when weight or height was skipped."""
    hyd_res = calculate_hydration_target(None, conservative_profile=cons)
    act_res = calculate_activity_and_sleep_targets(
        is_conservative=cons.active, goal=primary_objective
    )
    body_base = calculate_qualitative_body_baseline(
        country=profile.country, reason="prefer_not_to_say"
    )
    qual_expl = build_qualitative_explanations(
        reason="no_numbers_mode" if no_numbers_mode else "prefer_not_to_say",
        country=profile.country,
        hydration_result=hyd_res,
        activity_sleep_result=act_res,
        conservative_profile=cons,
    )
    target_row = HealthTarget(
        user_id=user.id,
        formula_version=FORMULA_VERSION,
        engine_version=FORMULA_VERSION,
        calorie_target_kcal=2000,
        calorie_range_min=None,
        calorie_range_max=None,
        protein_g=90,
        carbs_g=240,
        fat_g=65,
        fibre_g=25,
        hydration_ml=hyd_res.hydration_ml,
        daily_steps_target=7000 if cons.active else 8000,
        micronutrient_targets=select_micronutrient_reference(profile.biological_sex),
        safety_adjustments=list(
            dict.fromkeys(body_base.guidance_notes + hyd_res.notes + cons.notices)
        ),
        source_ids=list(
            dict.fromkeys(
                body_base.source_ids + hyd_res.source_ids + act_res.source_ids + cons.source_ids
            )
        ),
        explanations={k: asdict(v) for k, v in qual_expl.items()},
        conservative_mode=cons.active,
        is_active=True,
    )
    db.add(target_row)
    db.flush()
    _emit_target_event(db, user.id, target_row, qualitative=True)
    return None, serialize_target_row(target_row)


def persist_numeric_metrics_and_target(
    db: Session,
    *,
    user: User,
    profile: UserProfile,
    prefs: UserPreference | None,
    measurement: HealthMeasurement,
    weight_kg: float,
    height_cm: float,
    age_years: int,
    no_numbers_mode: bool,
    primary_objective: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Compute Engine v2 metrics/targets with screening attribution and persist them."""
    bmi_res = calculate_bmi(
        weight_kg=weight_kg,
        height_cm=height_cm,
        country=profile.country,
        waist_cm=measurement.waist_cm,
        muscle_mass_kg=measurement.muscle_mass_kg,
        body_fat_pct=measurement.body_fat_pct,
    )
    bmr_res = calculate_bmr(
        weight_kg=weight_kg,
        height_cm=height_cm,
        age_years=age_years,
        biological_sex=profile.biological_sex,
        body_fat_pct=measurement.body_fat_pct,
        country=profile.country,
    )
    tdee_res = calculate_tdee(
        bmr_kcal=bmr_res.bmr_kcal, activity_level=measurement.activity_level
    )
    _, cons = evaluate_user_screening_profile(
        db,
        user.id,
        age_years=age_years,
        bmi=bmi_res.bmi,
        waist_to_height_ratio=bmi_res.waist_to_height_ratio,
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
        source_ids=list(dict.fromkeys(bmi_res.source_ids + bmr_res.source_ids + tdee_res.source_ids)),
        bmr_uncertainty_note=bmr_res.bmr_uncertainty_note,
        is_estimated=True,
    )
    db.add(metric_row)

    target_res = calculate_nutrition_targets(
        weight_kg=weight_kg,
        bmi=bmi_res.bmi,
        tdee_kcal=tdee_res.tdee_kcal,
        primary_objective=primary_objective,
        biological_sex=profile.biological_sex,
        dietary_restrictions=prefs.dietary_restrictions if prefs else None,
        country=profile.country,
        conservative_profile=cons,
        dietary_pattern=prefs.dietary_pattern if prefs else None,
    )
    hyd_res = calculate_hydration_target(weight_kg=weight_kg, conservative_profile=cons)
    act_res = calculate_activity_and_sleep_targets(
        is_conservative=cons.active, goal=primary_objective
    )
    expl = build_aura_plan_explanations(
        bmi_result=bmi_res,
        bmr_result=bmr_res,
        tdee_result=tdee_res,
        target_result=target_res,
        hydration_result=hyd_res,
        activity_sleep_result=act_res,
        conservative_profile=cons,
        no_numbers_mode=no_numbers_mode,
        country=profile.country,
    )
    target_row = HealthTarget(
        user_id=user.id,
        formula_version=FORMULA_VERSION,
        engine_version=FORMULA_VERSION,
        calorie_target_kcal=target_res.calorie_target_kcal,
        calorie_range_min=None if no_numbers_mode else target_res.calorie_range_min,
        calorie_range_max=None if no_numbers_mode else target_res.calorie_range_max,
        protein_g=target_res.protein_g,
        carbs_g=target_res.carbs_g,
        fat_g=target_res.fat_g,
        fibre_g=target_res.fibre_g,
        hydration_ml=target_res.hydration_ml,
        daily_steps_target=target_res.daily_steps_target,
        micronutrient_targets=target_res.micronutrients,
        safety_adjustments=target_res.safety_adjustments,
        source_ids=target_res.source_ids,
        explanations={k: asdict(v) for k, v in expl.items()},
        conservative_mode=target_res.conservative_mode,
        is_active=True,
    )
    db.add(target_row)
    db.flush()
    _emit_target_event(db, user.id, target_row, qualitative=False)
    return serialize_metric_row(metric_row), serialize_target_row(target_row)
