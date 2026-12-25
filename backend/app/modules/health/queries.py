"""Read-only health overview and progress history queries."""

from datetime import timedelta
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.modules.health.engine import FORMULA_VERSION
from app.modules.health.models import (
    HealthMeasurement,
    HealthMetric,
    HealthTarget,
    ProgressRecord,
    UserGoal,
)
from app.modules.health.target_guardrails import is_custom_target
from app.modules.identity.models import User


def get_health_overview(db: Session, user: User) -> dict[str, Any]:
    """Return latest measurements, metrics, active goal, and active targets."""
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
                "recorded_at": format_utc_iso(meas.recorded_at),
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
                "source_ids": metric.source_ids,
                "bmr_uncertainty_note": metric.bmr_uncertainty_note,
                "is_estimated": metric.is_estimated,
                "calculated_at": format_utc_iso(metric.calculated_at),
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
                "conservative_mode": target.conservative_mode,
                "is_custom_override": is_custom_target(target),
                "target_mode": "custom" if is_custom_target(target) else "recommended",
            }
            if target
            else None
        ),
    }


def get_progress_history(db: Session, user: User, window_days: int = 30) -> dict[str, Any]:
    """Return weight and waist progress records over the requested day window."""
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
                "recorded_at": format_utc_iso(r.recorded_at),
            }
            for r in rows
        ],
        "weight_delta_kg": round(weights[-1] - weights[0], 2) if len(weights) >= 2 else None,
        "waist_delta_cm": round(waists[-1] - waists[0], 2) if len(waists) >= 2 else None,
        "recorded_at_latest": format_utc_iso(rows[-1].recorded_at) if rows else None,
    }
