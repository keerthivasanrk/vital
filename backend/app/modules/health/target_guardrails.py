"""Serializers and Conservative Mode custom target guardrails."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.modules.health.engine import (
    CALORIE_FLOOR_DEFAULT,
    CALORIE_FLOOR_FEMALE,
    CALORIE_FLOOR_MALE,
    ConservativeProfile,
    evaluate_conservative_mode,
)
from app.modules.health.models import (
    HealthMeasurement,
    HealthMetric,
    HealthTarget,
    UserHealthScreening,
)
from app.modules.identity.models import User, UserProfile


def evaluate_user_screening_profile(
    db: Session,
    user_id: str,
    *,
    age_years: int | None,
    bmi: float | None = None,
    waist_to_height_ratio: float | None = None,
) -> tuple[UserHealthScreening | None, ConservativeProfile]:
    """Load persisted health screening (if any) and evaluate ConservativeProfile."""
    screening = db.scalar(
        select(UserHealthScreening).where(UserHealthScreening.user_id == user_id)
    )
    if screening is None:
        return None, evaluate_conservative_mode(
            age_years=age_years,
            bmi=bmi,
            waist_to_height_ratio=waist_to_height_ratio,
        )
    profile = evaluate_conservative_mode(
        parq_flagged=screening.parq_flagged,
        parq_responses=screening.parq_responses,
        conditions=screening.conditions,
        medications=screening.medications,
        pregnancy_or_breastfeeding=screening.pregnancy_or_breastfeeding,
        injuries=screening.injuries,
        ed_safeguard_flag=screening.ed_safeguard_flag,
        age_years=age_years,
        bmi=bmi,
        waist_to_height_ratio=waist_to_height_ratio,
    )
    return screening, profile


def serialize_metric_row(metric: HealthMetric) -> dict[str, Any]:
    """Convert a HealthMetric ORM row to its API dictionary representation."""
    return {
        "id": metric.id,
        "formula_version": metric.formula_version,
        "bmi": metric.bmi,
        "bmi_category": metric.bmi_category,
        "waist_to_height_ratio": metric.waist_to_height_ratio,
        "bmr_kcal": metric.bmr_kcal,
        "bmr_equation": metric.bmr_equation,
        "tdee_kcal": metric.tdee_kcal,
        "activity_factor": metric.activity_factor,
        "safety_notes": metric.safety_notes,
        "source_ids": metric.source_ids,
        "bmr_uncertainty_note": metric.bmr_uncertainty_note,
        "is_estimated": metric.is_estimated,
    }


def is_custom_target(target: HealthTarget) -> bool:
    """Return True when a HealthTarget row represents a custom user override."""
    return target.formula_version.endswith("-custom") or target.engine_version.endswith("-custom")


def serialize_target_row(target: HealthTarget) -> dict[str, Any]:
    """Convert a HealthTarget ORM row to its API dictionary representation."""
    custom = is_custom_target(target)
    return {
        "id": target.id,
        "formula_version": target.formula_version,
        "engine_version": target.engine_version,
        "calorie_target_kcal": target.calorie_target_kcal,
        "calorie_range_min": target.calorie_range_min,
        "calorie_range_max": target.calorie_range_max,
        "protein_g": target.protein_g,
        "carbs_g": target.carbs_g,
        "fat_g": target.fat_g,
        "fibre_g": target.fibre_g,
        "hydration_ml": target.hydration_ml,
        "daily_steps_target": target.daily_steps_target,
        "micronutrient_targets": target.micronutrient_targets,
        "safety_adjustments": target.safety_adjustments,
        "source_ids": target.source_ids,
        "explanations": target.explanations,
        "conservative_mode": target.conservative_mode,
        "is_custom_override": custom,
        "target_mode": "custom" if custom else "recommended",
    }


def apply_custom_target_guardrails(
    db: Session,
    *,
    user: User,
    profile: UserProfile | None,
    next_kcal: int,
    next_protein_g: int,
    age_years: int,
) -> tuple[int, int, list[str], bool, list[str]]:
    """Enforce adult calorie floors and Conservative Mode caps on custom target updates."""
    sex = (profile.biological_sex or "").lower() if profile else ""
    floor_kcal = (
        CALORIE_FLOOR_MALE
        if sex == "male"
        else CALORIE_FLOOR_FEMALE if sex == "female" else CALORIE_FLOOR_DEFAULT
    )
    latest_metric = db.scalar(
        select(HealthMetric)
        .where(HealthMetric.user_id == user.id)
        .order_by(desc(HealthMetric.calculated_at))
    )
    latest_meas = db.scalar(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == user.id)
        .order_by(desc(HealthMeasurement.recorded_at))
    )
    _, cons = evaluate_user_screening_profile(
        db,
        user.id,
        age_years=age_years,
        bmi=latest_metric.bmi if latest_metric else None,
        waist_to_height_ratio=latest_metric.waist_to_height_ratio if latest_metric else None,
    )

    warnings: list[str] = []
    if next_kcal < floor_kcal:
        next_kcal = floor_kcal
        warnings.append(
            f"Calorie target clamped to minimum safe adult floor ({floor_kcal} kcal/day)."
        )

    if cons.block_deficit and latest_metric is not None:
        maint_floor = max(floor_kcal, round(latest_metric.tdee_kcal))
        if next_kcal < maint_floor:
            next_kcal = maint_floor
            warnings.append(
                "Conservative Mode blocked custom calorie deficit; target held at maintenance."
            )
    elif cons.active and latest_metric is not None and cons.max_deficit_kcal < 500:
        min_allowed = max(floor_kcal, round(latest_metric.tdee_kcal) - cons.max_deficit_kcal)
        if next_kcal < min_allowed:
            next_kcal = min_allowed
            warnings.append(
                f"Conservative Mode capped custom deficit at {cons.max_deficit_kcal} kcal/day."
            )

    if (
        cons.max_protein_per_kg is not None
        and latest_meas is not None
        and latest_meas.weight_kg is not None
    ):
        max_protein_g = max(30, round(latest_meas.weight_kg * cons.max_protein_per_kg))
        if next_protein_g > max_protein_g:
            next_protein_g = max_protein_g
            if cons.protein_note:
                warnings.append(cons.protein_note)

    source_ids = list(dict.fromkeys(["issn-diets-2017"] + cons.source_ids))
    return next_kcal, next_protein_g, warnings, cons.active, source_ids
