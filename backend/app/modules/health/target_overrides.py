"""Custom health target overrides and reset-to-recommended workflows."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.health.calculations import recalculate_for_user
from app.modules.health.engine import FORMULA_VERSION
from app.modules.health.models import HealthTarget, UserGoal
from app.modules.health.screening import screening_age_years
from app.modules.health.target_builder import persist_qualitative_target
from app.modules.health.target_guardrails import (
    apply_custom_target_guardrails,
    evaluate_user_screening_profile,
)
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile, UserSettings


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
) -> dict[str, Any]:
    """Allow custom target adjustments while enforcing adult calorie floors and Conservative Mode."""
    require_health_consent(db, user.id)
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    current = db.scalar(
        select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
    )
    base_kcal = current.calorie_target_kcal if current else 2000
    raw_kcal = calorie_target_kcal if calorie_target_kcal is not None else base_kcal
    raw_p = protein_g if protein_g is not None else (current.protein_g if current else 120)

    next_kcal, next_p, warnings, cons_active, source_ids = apply_custom_target_guardrails(
        db,
        user=user,
        profile=profile,
        next_kcal=raw_kcal,
        next_protein_g=raw_p,
        age_years=screening_age_years(profile),
    )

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
        engine_version=f"{FORMULA_VERSION}-custom",
        calorie_target_kcal=next_kcal,
        calorie_range_min=next_kcal,
        calorie_range_max=next_kcal,
        protein_g=next_p,
        carbs_g=next_c,
        fat_g=next_f,
        fibre_g=current.fibre_g if current else 30,
        hydration_ml=next_h,
        daily_steps_target=next_steps,
        micronutrient_targets=current.micronutrient_targets if current else {},
        safety_adjustments=warnings,
        source_ids=source_ids,
        explanations=current.explanations if current else {},
        conservative_mode=cons_active,
        is_active=True,
    )
    db.add(new_target)
    db.commit()
    return {
        "id": new_target.id,
        "formula_version": new_target.formula_version,
        "engine_version": new_target.engine_version,
        "calorie_target_kcal": new_target.calorie_target_kcal,
        "calorie_range_min": new_target.calorie_range_min,
        "calorie_range_max": new_target.calorie_range_max,
        "protein_g": new_target.protein_g,
        "carbs_g": new_target.carbs_g,
        "fat_g": new_target.fat_g,
        "fibre_g": new_target.fibre_g,
        "hydration_ml": new_target.hydration_ml,
        "daily_steps_target": new_target.daily_steps_target,
        "conservative_mode": new_target.conservative_mode,
        "safety_adjustments": warnings,
        "is_custom_override": True,
        "target_mode": "custom",
        "adjustment_reason": "custom_override",
    }


def reset_health_targets(db: Session, user: User) -> dict[str, Any]:
    """Recompute deterministic Recommended targets from latest measurement, goal, and screening."""
    require_health_consent(db, user.id)
    recomputed = recalculate_for_user(db, user, commit=False)
    if recomputed is not None:
        metrics_dict = recomputed["metrics"]
        target_dict = recomputed["targets"]
    else:
        profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
        if profile is None:
            raise VitalAppError(
                status_code=404,
                error_code="profile_not_found",
                title="Profile Not Found",
                detail="User profile not found.",
            )
        for prev in db.scalars(
            select(HealthTarget).where(
                HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True)
            )
        ).all():
            prev.is_active = False

        active_goal = db.scalar(
            select(UserGoal).where(UserGoal.user_id == user.id, UserGoal.is_active.is_(True))
        )
        settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
        _, cons = evaluate_user_screening_profile(
            db, user.id, age_years=screening_age_years(profile)
        )
        metrics_dict, target_dict = persist_qualitative_target(
            db,
            user=user,
            profile=profile,
            no_numbers_mode=bool(settings and settings.no_numbers_mode),
            primary_objective=active_goal.primary_objective if active_goal else "general_fitness",
            cons=cons,
        )

    record_audit(
        db,
        actor_user_id=user.id,
        action="HEALTH_TARGETS_RESET",
        target_type="health_target",
        target_id=str(target_dict.get("id", user.id)),
        details={"adjustment_reason": "reset_to_recommended"},
    )
    db.commit()
    return {
        **target_dict,
        "metrics": metrics_dict,
        "is_custom_override": False,
        "target_mode": "recommended",
        "adjustment_reason": "reset_to_recommended",
    }
