"""Service layer for Health goals, screening, custom targets, Aura Plan, and onboarding hooks."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.health.aura_plan import get_aura_plan
from app.modules.health.calculations import (
    recalculate_for_user,
    record_measurement_and_recalculate,
)
from app.modules.health.engine import arbitrate_objectives
from app.modules.health.models import UserGoal, UserGoalHistory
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
    upsert_health_screening,
)
from app.modules.health.target_overrides import (
    customize_health_targets,
    reset_health_targets,
)
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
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
    "reset_health_targets",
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
