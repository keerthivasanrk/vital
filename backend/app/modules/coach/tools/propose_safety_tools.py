"""Target-change proposal and Conservative Mode / calorie floor validation."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.modules.coach.previews import create_action_preview, serialize_action_preview
from app.modules.health.engine import (
    CALORIE_FLOOR_DEFAULT,
    CALORIE_FLOOR_FEMALE,
    CALORIE_FLOOR_MALE,
    MAX_SAFE_DEFICIT_KCAL,
)
from app.modules.health.models import HealthMeasurement, HealthMetric, HealthTarget
from app.modules.health.screening import screening_age_years
from app.modules.health.target_guardrails import evaluate_user_screening_profile
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile


def refuse_proposal(reason_code: str, detail: str, **extra: Any) -> dict[str, Any]:
    """Return a clean non-mutating tool refusal payload."""
    return {
        "proposed": False,
        "refused": True,
        "status": "refused",
        "reason_code": reason_code,
        "detail": detail,
        "preview": None,
        **extra,
    }


def propose_target_change(
    db: Session,
    user: User,
    *,
    calorie_target_kcal: int | None = None,
    protein_g: int | None = None,
    carbs_g: int | None = None,
    fat_g: int | None = None,
    hydration_ml: int | None = None,
    daily_steps_target: int | None = None,
    primary_objective: str | None = None,
    secondary_objectives: list[str] | None = None,
    reset_to_recommended: bool = False,
    session_id_chat: str | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Validate against Conservative Mode and calorie floors BEFORE creating a target ActionPreview."""
    require_health_consent(db, user.id)
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    metric = db.scalar(
        select(HealthMetric)
        .where(HealthMetric.user_id == user.id)
        .order_by(desc(HealthMetric.calculated_at))
    )
    meas = db.scalar(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == user.id)
        .order_by(desc(HealthMeasurement.recorded_at))
    )
    active_target = db.scalar(
        select(HealthTarget).where(
            HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True)
        )
    )
    sex = (profile.biological_sex or "").lower() if profile else ""
    floor_kcal = (
        CALORIE_FLOOR_MALE
        if sex == "male"
        else CALORIE_FLOOR_FEMALE if sex == "female" else CALORIE_FLOOR_DEFAULT
    )

    _, cons = evaluate_user_screening_profile(
        db,
        user.id,
        age_years=screening_age_years(profile),
        bmi=metric.bmi if metric else None,
        waist_to_height_ratio=metric.waist_to_height_ratio if metric else None,
    )

    if primary_objective == "weight_loss" and cons.block_deficit:
        return refuse_proposal(
            "conservative_deficit_blocked",
            "Conservative Mode pauses weight-loss deficits based on your health screening or BMI.",
            safety_floor_kcal=floor_kcal,
            conservative_mode=cons.active,
        )

    if calorie_target_kcal is not None:
        if calorie_target_kcal < floor_kcal:
            return refuse_proposal(
                "below_calorie_floor",
                f"Requested {calorie_target_kcal} kcal is below VITAL's safe adult floor ({floor_kcal} kcal/day).",
                safety_floor_kcal=floor_kcal,
                requested_kcal=calorie_target_kcal,
                conservative_mode=cons.active,
            )
        if cons.block_deficit:
            maint_floor = (
                max(floor_kcal, round(metric.tdee_kcal))
                if metric
                else max(floor_kcal, active_target.calorie_target_kcal if active_target else floor_kcal)
            )
            if calorie_target_kcal < maint_floor:
                return refuse_proposal(
                    "conservative_deficit_blocked",
                    f"Conservative Mode blocks calorie deficits below maintenance ({maint_floor} kcal/day).",
                    safety_floor_kcal=floor_kcal,
                    maint_floor_kcal=maint_floor,
                    requested_kcal=calorie_target_kcal,
                    conservative_mode=True,
                )
        elif metric is not None:
            cap = cons.max_deficit_kcal if cons.active else MAX_SAFE_DEFICIT_KCAL
            min_allowed = max(floor_kcal, round(metric.tdee_kcal) - cap)
            if calorie_target_kcal < min_allowed:
                code = "conservative_deficit_cap_exceeded" if cons.active else "unsafe_deficit_cap_exceeded"
                return refuse_proposal(
                    code,
                    f"Requested {calorie_target_kcal} kcal exceeds safe deficit cap (minimum allowed {min_allowed} kcal/day).",
                    safety_floor_kcal=floor_kcal,
                    min_allowed_kcal=min_allowed,
                    requested_kcal=calorie_target_kcal,
                    conservative_mode=cons.active,
                )

    if protein_g is not None and cons.max_protein_per_kg is not None and meas and meas.weight_kg:
        max_protein_g = max(30, round(meas.weight_kg * cons.max_protein_per_kg))
        if protein_g > max_protein_g:
            return refuse_proposal(
                "renal_protein_cap_exceeded",
                f"Conservative renal guidance caps protein at {max_protein_g} g/day.",
                safety_floor_kcal=floor_kcal,
                conservative_mode=cons.active,
            )

    if reset_to_recommended:
        pv = create_action_preview(
            db, user, action_type="reset_targets", title="Reset Targets to Recommended",
            summary="Recomputes deterministic health-engine targets from your latest profile.",
            payload={}, session_id=session_id_chat, idempotency_key=idempotency_key,
        )
    elif primary_objective:
        pv = create_action_preview(
            db, user, action_type="update_goal",
            title=f"Set Goal: {primary_objective.replace('_', ' ').title()}",
            summary="Updates active wellness goal and recalculates deterministic targets.",
            payload={"primary_objective": primary_objective, "secondary_objectives": list(secondary_objectives or [])},
            session_id=session_id_chat, idempotency_key=idempotency_key,
        )
    else:
        payload = {
            k: v
            for k, v in {
                "calorie_target_kcal": calorie_target_kcal,
                "protein_g": protein_g,
                "carbs_g": carbs_g,
                "fat_g": fat_g,
                "hydration_ml": hydration_ml,
                "daily_steps_target": daily_steps_target,
            }.items()
            if v is not None
        }
        if not payload:
            return refuse_proposal("empty_target_change", "No target fields provided to update.")
        pv = create_action_preview(
            db, user, action_type="update_targets", title="Update Daily Health Targets",
            summary="Applies validated custom target adjustments within safety floors.",
            payload=payload, session_id=session_id_chat, idempotency_key=idempotency_key,
        )
    return {"proposed": True, "refused": False, "preview": serialize_action_preview(pv)}
