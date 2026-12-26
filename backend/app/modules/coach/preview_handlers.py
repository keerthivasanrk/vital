"""Deterministic commit mutation handlers for VitaActionPreview."""

from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.coach.actions import execute_coach_action
from app.modules.coach.memories import save_memory
from app.modules.coach.models_v2 import VitaActionPreview
from app.modules.coach.preview_undo import undo_preview_action
from app.modules.fitness.recovery_service import activate_planned_recovery_day
from app.modules.fitness.schemas import RescheduleRequest, WorkoutGenerateRequest
from app.modules.fitness.service import dynamic_reschedule, generate_workout_plan
from app.modules.gamification.service import create_challenge
from app.modules.health.models import HealthTarget
from app.modules.health.schemas import GoalCreateRequest
from app.modules.health.service import (
    create_or_replace_goal,
    customize_health_targets,
    reset_health_targets,
)
from app.modules.identity.consents import require_consent
from app.modules.identity.models import User
from app.modules.nutrition.schemas import MealCreateRequest
from app.modules.nutrition.service import log_meal
from app.modules.platform.models import ScheduledTask

__all__ = ["apply_preview_action", "undo_preview_action"]


def apply_preview_action(
    db: Session, user: User, preview: VitaActionPreview
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Execute the validated mutation for a pending preview and enrich rollback metadata."""
    p = dict(preview.payload_json or {})
    rb = dict(preview.rollback_payload_json or {})
    atype = preview.action_type

    if atype == "generate_workout":
        res = generate_workout_plan(
            db,
            user,
            WorkoutGenerateRequest(
                training_style=p.get("training_style", "home"),
                weekly_days=int(p.get("weekly_days", 4)),
                session_minutes=p.get("session_minutes"),
            ),
            force_apply=True,
        )
        rb["created_plan_id"] = res["plan"]["id"]
        rb["created_session_ids"] = list(res.get("weekly_session_ids", []))
        return res, rb

    if atype in {"switch_workout_home", "log_hydration"}:
        res = execute_coach_action(db, user, action_type=atype, payload=p)
        if atype == "log_hydration":
            rb["created_hydration_id"] = res["result"]["id"]
        return res["result"], rb

    if atype == "adapt_schedule":
        return dynamic_reschedule(db, user, RescheduleRequest.model_validate(p)), rb

    if atype == "activate_recovery_day":
        res = activate_planned_recovery_day(db, user, note=p.get("note"))
        if not (rb.get("previous_schedule_item") or {}).get("existed"):
            from app.modules.fitness.models import DailyScheduleItem
            rec = db.scalar(
                select(DailyScheduleItem).where(
                    DailyScheduleItem.user_id == user.id,
                    DailyScheduleItem.activity_type == "recovery",
                    DailyScheduleItem.title == "Planned Recovery Day",
                )
            )
            if rec is not None:
                rb["created_schedule_item_id"] = rec.id
        return res, rb

    if atype == "update_targets":
        res = customize_health_targets(
            db,
            user,
            calorie_target_kcal=p.get("calorie_target_kcal"),
            protein_g=p.get("protein_g"),
            carbs_g=p.get("carbs_g"),
            fat_g=p.get("fat_g"),
            hydration_ml=p.get("hydration_ml"),
            daily_steps_target=p.get("daily_steps_target"),
        )
        rb["created_target_id"] = res["id"]
        return res, rb

    if atype == "reset_targets":
        res = reset_health_targets(db, user)
        rb["created_target_id"] = res.get("id")
        return res, rb

    if atype == "update_goal":
        goal = create_or_replace_goal(
            db,
            user,
            GoalCreateRequest(
                primary_objective=str(p.get("primary_objective", "general_fitness")),
                secondary_objectives=list(p.get("secondary_objectives", [])),
                goal_weight_kg=p.get("goal_weight_kg"),
                experience_level=str(p.get("experience_level", "beginner")),
            ),
        )
        rb["created_goal_id"] = goal.id
        active_t = db.scalar(
            select(HealthTarget).where(
                HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True)
            )
        )
        rb["created_target_id"] = active_t.id if active_t else None
        return {"goal_id": goal.id, "primary_objective": goal.primary_objective}, rb

    if atype in {"save_memory", "save_diet_preference"}:
        if p.get("requires_ai_personalization"):
            require_consent(db, user.id, "ai_personalization")
        if p.get("restriction"):
            res = execute_coach_action(db, user, action_type="save_diet_preference", payload=p)
            mem = res["result"].get("memory")
            if isinstance(mem, dict):
                rb["created_memory_id"] = mem.get("id")
            return res["result"], rb
        saved = save_memory(
            db,
            user,
            memory_key=str(p["memory_key"]),
            memory_value=str(p["memory_value"]),
            source=str(p.get("source", "user_approved")),
        )
        rb["created_memory_id"] = saved["id"]
        return saved, rb

    if atype == "log_meal":
        meal = log_meal(db, user, MealCreateRequest.model_validate(p))
        rb["created_meal_id"] = meal.id
        return {
            "meal_id": meal.id,
            "total_calories": meal.total_calories,
            "total_protein_g": meal.total_protein_g,
        }, rb

    if atype == "schedule_reminder":
        task = ScheduledTask(
            user_id=user.id,
            task_type=f"vita_reminder:{p.get('category', 'hydration')}",
            scheduled_for=datetime.fromisoformat(str(p["scheduled_for_iso"])),
            status="pending",
            payload={
                "title": p.get("title"),
                "scheduled_time": p.get("scheduled_time"),
                "category": p.get("category"),
            },
        )
        db.add(task)
        db.flush()
        rb["created_task_id"] = task.id
        return {
            "task_id": task.id,
            "scheduled_time": p.get("scheduled_time"),
            "title": p.get("title"),
        }, rb

    if atype == "create_challenge":
        ch = create_challenge(
            db,
            user,
            title=str(p.get("title", "7-Day VITAL Momentum Battle")),
            category=str(p.get("category", "consistency")),
            duration_days=int(p.get("duration_days", 7)),
        )
        rb["created_challenge_id"] = ch.id
        return {"challenge_id": ch.id, "title": ch.title, "category": ch.category}, rb

    raise VitalAppError(
        status_code=400,
        error_code="unsupported_preview_action",
        title="Unsupported Preview Action",
        detail=f"Unsupported action_type: {atype}",
    )
