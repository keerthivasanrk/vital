"""Service layer for Health goals, screening, custom targets, Aura Plan, and onboarding hooks."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.health.aura_plan import get_aura_plan
from app.modules.health.calculations import (
    recalculate_for_user,
    record_measurement_and_recalculate,
)
from app.modules.health.engine import FORMULA_VERSION, arbitrate_objectives
from app.modules.health.models import HealthTarget, UserGoal, UserGoalHistory
from app.modules.health.queries import get_health_overview, get_progress_history
from app.modules.health.references import list_source_registry, sync_source_registry
from app.modules.health.sample_day import build_sample_day_payload
from app.modules.health.schemas import (
    GoalCreateRequest,
    GoalUpdateRequest,
    MeasurementCreateRequest,
)
from app.modules.health.screening import (
    get_user_screening,
    screening_age_years,
    upsert_health_screening,
)
from app.modules.health.target_guardrails import apply_custom_target_guardrails
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile
from app.modules.identity.service import register_onboarding_stage_handler

__all__ = [
    "build_sample_day_payload",
    "create_or_replace_goal",
    "customize_health_targets",
    "get_aura_plan",
    "get_health_overview",
    "get_progress_history",
    "get_user_screening",
    "list_source_registry",
    "recalculate_for_user",
    "record_measurement_and_recalculate",
    "sync_source_registry",
    "update_goal",
    "upsert_health_screening",
]


def create_or_replace_goal(db: Session, user: User, payload: GoalCreateRequest) -> UserGoal:
    """Create or replace the user's active goal with deterministic objective conflict arbitration."""
    require_health_consent(db, user.id)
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
        payload={
            "user_id": user.id,
            "primary_objective": primary,
            "secondary_objectives": secondary,
        },
    )
    recalculate_for_user(db, user, commit=False)
    db.commit()
    db.refresh(goal)
    return goal


def update_goal(db: Session, user: User, goal_id: str, payload: GoalUpdateRequest) -> UserGoal:
    """Update an existing goal and recompute health targets deterministically."""
    require_health_consent(db, user.id)
    goal = db.get(UserGoal, goal_id)
    if not goal or goal.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="goal_not_found",
            title="Goal Not Found",
            detail="Goal not found.",
        )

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
        "calorie_target_kcal": new_target.calorie_target_kcal,
        "protein_g": new_target.protein_g,
        "carbs_g": new_target.carbs_g,
        "fat_g": new_target.fat_g,
        "hydration_ml": new_target.hydration_ml,
        "daily_steps_target": new_target.daily_steps_target,
        "conservative_mode": new_target.conservative_mode,
        "safety_adjustments": warnings,
    }


def _handle_onboarding_stage_2(db: Session, user: User, data: dict[str, object]) -> None:
    if (
        data.get("weight_kg") is None
        and not data.get("prefer_not_to_say")
        and "weight_kg" not in data
    ):
        return
    req = MeasurementCreateRequest.model_validate(
        {
            "weight_kg": data.get("weight_kg"),
            "height_cm": data.get("height_cm"),
            "waist_cm": data.get("waist_cm"),
            "body_fat_pct": data.get("body_fat_pct"),
            "muscle_mass_kg": data.get("muscle_mass_kg"),
            "activity_level": data.get("activity_level", "moderately_active"),
            "skip_reason": "prefer_not_to_say" if data.get("weight_kg") is None else None,
        }
    )
    record_measurement_and_recalculate(db, user, req)


def _handle_onboarding_stage_3(db: Session, user: User, data: dict[str, object]) -> None:
    if not data.get("primary_objective"):
        return
    req = GoalCreateRequest.model_validate(
        {
            "primary_objective": data["primary_objective"],
            "secondary_objectives": data.get("secondary_objectives", []),
            "goal_weight_kg": data.get("goal_weight_kg"),
            "experience_level": data.get("experience_level", "beginner"),
        }
    )
    create_or_replace_goal(db, user, req)


register_onboarding_stage_handler(2, _handle_onboarding_stage_2)
register_onboarding_stage_handler(3, _handle_onboarding_stage_3)
