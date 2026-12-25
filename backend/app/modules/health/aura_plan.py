"""Aura Plan Reveal assembly with 'Why this number?' explainers and DB source citations."""

from dataclasses import asdict
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.modules.health.engine import (
    FORMULA_VERSION,
    build_qualitative_explanations,
    calculate_activity_and_sleep_targets,
    calculate_hydration_target,
)
from app.modules.health.models import HealthMeasurement, HealthMetric, HealthTarget
from app.modules.health.references import list_source_registry
from app.modules.health.screening import get_user_screening, screening_age_years
from app.modules.health.target_guardrails import (
    evaluate_user_screening_profile,
    serialize_metric_row,
    serialize_target_row,
)
from app.modules.identity.models import User, UserProfile, UserSettings


def get_aura_plan(db: Session, user: User) -> dict[str, Any]:
    """Assemble Aura Plan Reveal with 'Why this number?' explainers and synced DB references."""
    all_refs = list_source_registry(db)
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    latest_meas = db.scalar(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == user.id)
        .order_by(desc(HealthMeasurement.recorded_at))
    )
    latest_metric = db.scalar(
        select(HealthMetric)
        .where(HealthMetric.user_id == user.id)
        .order_by(desc(HealthMetric.calculated_at))
    )
    active_target = db.scalar(
        select(HealthTarget).where(
            HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True)
        )
    )

    country = profile.country if profile else "IN"
    no_numbers_mode = bool(settings and settings.no_numbers_mode)
    hide_weight_trends = bool(settings and settings.hide_weight_trends)
    screening_dict = get_user_screening(db, user)
    _, cons = evaluate_user_screening_profile(
        db,
        user.id,
        age_years=screening_age_years(profile),
        bmi=latest_metric.bmi if latest_metric else None,
        waist_to_height_ratio=latest_metric.waist_to_height_ratio if latest_metric else None,
    )
    is_qualitative = (
        no_numbers_mode
        or latest_meas is None
        or latest_meas.weight_kg is None
        or latest_meas.height_cm is None
    )

    if active_target is None or no_numbers_mode:
        weight_opt = (
            None
            if (latest_meas is None or latest_meas.weight_kg is None)
            else latest_meas.weight_kg
        )
        hyd_res = calculate_hydration_target(weight_opt, conservative_profile=cons)
        act_res = calculate_activity_and_sleep_targets(is_conservative=cons.active)
        qual = build_qualitative_explanations(
            reason="no_numbers_mode" if no_numbers_mode else "prefer_not_to_say",
            country=country,
            hydration_result=hyd_res,
            activity_sleep_result=act_res,
            conservative_profile=cons,
        )
        explanations = {k: asdict(v) for k, v in qual.items()}
        target_payload = (
            serialize_target_row(active_target)
            if active_target
            else {
                "formula_version": FORMULA_VERSION,
                "engine_version": FORMULA_VERSION,
                "hydration_ml": hyd_res.hydration_ml,
                "daily_steps_target": 7000 if cons.active else 8000,
                "safety_adjustments": cons.notices,
                "source_ids": list(
                    dict.fromkeys(hyd_res.source_ids + act_res.source_ids + cons.source_ids)
                ),
                "conservative_mode": cons.active,
                "is_custom_override": False,
                "target_mode": "recommended",
            }
        )
        if no_numbers_mode:
            target_payload.update(
                {
                    "calorie_target_kcal": None,
                    "calorie_range_min": None,
                    "calorie_range_max": None,
                    "protein_g": None,
                    "carbs_g": None,
                    "fat_g": None,
                }
            )
        calorie_range = None
    else:
        target_payload = serialize_target_row(active_target)
        explanations = dict(active_target.explanations or {})
        if not explanations:
            qual = build_qualitative_explanations(country=country, conservative_profile=cons)
            explanations = {k: asdict(v) for k, v in qual.items()}
        calorie_range = (
            {
                "min": active_target.calorie_range_min,
                "max": active_target.calorie_range_max,
                "unit": "kcal/day",
            }
            if active_target.calorie_range_min is not None
            and active_target.calorie_range_max is not None
            else None
        )

    cited_ids: set[str] = set(target_payload.get("source_ids") or [])
    for card in explanations.values():
        if isinstance(card, dict):
            cited_ids.update(card.get("source_ids") or [])
    if latest_metric and latest_metric.source_ids:
        cited_ids.update(latest_metric.source_ids)
    cited_refs = [r for r in all_refs if r["id"] in cited_ids] if cited_ids else all_refs

    is_custom_override = bool(target_payload.get("is_custom_override", False))
    return {
        "formula_version": FORMULA_VERSION,
        "engine_version": target_payload.get("engine_version", FORMULA_VERSION),
        "is_custom_override": is_custom_override,
        "target_mode": "custom" if is_custom_override else "recommended",
        "active_target": target_payload,
        "calorie_range": calorie_range,
        "metrics": (
            None
            if no_numbers_mode or latest_metric is None
            else serialize_metric_row(latest_metric)
        ),
        "bmr_uncertainty_note": latest_metric.bmr_uncertainty_note if latest_metric else None,
        "conservative_mode": cons.active,
        "conservative_reasons": cons.triggers,
        "conservative_notices": cons.notices,
        "needs_clinical_review": cons.needs_clinical_review,
        "no_numbers_mode": no_numbers_mode,
        "hide_weight_trends": hide_weight_trends,
        "is_qualitative_baseline": is_qualitative,
        "explanations": explanations,
        "screening": screening_dict,
        "references": cited_refs,
        "non_diagnostic_notice": (
            "VITAL estimates are wellness guidance only, not medical diagnosis or treatment."
        ),
    }
