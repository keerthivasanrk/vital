"""Pre-change rollback snapshot builders for reversible VITA ActionPreview entries."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds
from app.modules.coach.models import CoachMemory
from app.modules.fitness.models import DailyScheduleItem, WorkoutPlan, WorkoutSession
from app.modules.health.models import HealthTarget, UserGoal
from app.modules.identity.models import UserPreference, UserProfile


def snapshot_schedule_item(item: DailyScheduleItem | None) -> dict[str, Any]:
    """Serialize a DailyScheduleItem row for rollback restoration."""
    if item is None:
        return {"existed": False}
    return {
        "existed": True,
        "id": item.id,
        "schedule_date": item.schedule_date.isoformat(),
        "scheduled_time": item.scheduled_time,
        "activity_type": item.activity_type,
        "title": item.title,
        "status": item.status,
        "details": dict(item.details or {}),
    }


def _today_schedule_item(
    db: Session, user_id: str, activity_type: str
) -> DailyScheduleItem | None:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    return db.scalar(
        select(DailyScheduleItem)
        .where(
            DailyScheduleItem.user_id == user_id,
            DailyScheduleItem.schedule_date == local_today,
            DailyScheduleItem.activity_type == activity_type,
        )
        .order_by(DailyScheduleItem.scheduled_time.asc())
    )


def snapshot_for_action(
    db: Session, user_id: str, action_type: str, payload: dict[str, Any]
) -> dict[str, Any]:
    """Capture deterministic pre-mutation rollback state for a pending VitaActionPreview."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")

    if action_type == "generate_workout":
        active_plan = db.scalar(
            select(WorkoutPlan)
            .where(WorkoutPlan.user_id == user_id, WorkoutPlan.is_active.is_(True))
            .order_by(desc(WorkoutPlan.created_at))
        )
        future_sess = list(
            db.scalars(
                select(WorkoutSession).where(
                    WorkoutSession.user_id == user_id,
                    WorkoutSession.scheduled_date >= local_today,
                    WorkoutSession.status.in_(["scheduled", "rescheduled"]),
                    WorkoutSession.started_at.is_(None),
                )
            ).all()
        )
        return {
            "previous_active_plan_id": active_plan.id if active_plan else None,
            "previous_session_states": [{"id": s.id, "status": s.status} for s in future_sess],
            "previous_schedule_item": snapshot_schedule_item(
                _today_schedule_item(db, user_id, "workout")
            ),
            "created_plan_id": None,
            "created_session_ids": [],
        }

    if action_type == "switch_workout_home":
        sess = db.get(WorkoutSession, str(payload.get("session_id", "")))
        return {
            "session_id": sess.id if sess else None,
            "previous_title": sess.title if sess else None,
            "previous_training_style": sess.training_style if sess else None,
            "previous_planned_exercises": list(sess.planned_exercises or []) if sess else [],
            "previous_schedule_item": snapshot_schedule_item(
                _today_schedule_item(db, user_id, "workout")
            ),
        }

    if action_type == "adapt_schedule":
        item = db.get(DailyScheduleItem, str(payload.get("schedule_item_id", "")))
        rebalanced_rows: list[dict[str, Any]] = []
        if payload.get("action") == "update_weekly_plan" and item is not None:
            active_plan = db.scalar(
                select(WorkoutPlan)
                .where(WorkoutPlan.user_id == user_id, WorkoutPlan.is_active.is_(True))
                .order_by(desc(WorkoutPlan.created_at))
            )
            if active_plan is not None:
                for ws in db.scalars(
                    select(WorkoutSession).where(
                        WorkoutSession.user_id == user_id,
                        WorkoutSession.plan_id == active_plan.id,
                        WorkoutSession.scheduled_date >= item.schedule_date,
                        WorkoutSession.status.in_(["scheduled", "rescheduled"]),
                        WorkoutSession.started_at.is_(None),
                    )
                ).all():
                    rebalanced_rows.append(
                        {
                            "id": ws.id,
                            "scheduled_date": ws.scheduled_date.isoformat(),
                            "status": ws.status,
                        }
                    )
        return {
            "previous_schedule_item": snapshot_schedule_item(item),
            "previous_session_dates": rebalanced_rows,
        }

    if action_type == "activate_recovery_day":
        return {
            "previous_schedule_item": snapshot_schedule_item(
                _today_schedule_item(db, user_id, "recovery")
            )
        }

    if action_type in {"update_targets", "reset_targets", "update_goal"}:
        active_target = db.scalar(
            select(HealthTarget).where(
                HealthTarget.user_id == user_id, HealthTarget.is_active.is_(True)
            )
        )
        active_goal = db.scalar(
            select(UserGoal).where(UserGoal.user_id == user_id, UserGoal.is_active.is_(True))
        )
        return {
            "previous_target_id": active_target.id if active_target else None,
            "previous_goal_id": active_goal.id if active_goal else None,
            "created_target_id": None,
            "created_goal_id": None,
        }

    if action_type in {"save_memory", "save_diet_preference"}:
        mem_key = str(payload.get("memory_key", "")).strip()
        mem = (
            db.scalar(
                select(CoachMemory).where(
                    CoachMemory.user_id == user_id, CoachMemory.memory_key == mem_key
                )
            )
            if mem_key
            else None
        )
        prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user_id))
        return {
            "memory_key": mem_key or None,
            "memory_existed": mem is not None,
            "previous_memory_id": mem.id if mem else None,
            "previous_memory_value": mem.memory_value if mem else None,
            "previous_memory_source": mem.source if mem else None,
            "previous_dietary_restrictions": (
                list(prefs.dietary_restrictions or []) if prefs is not None else None
            ),
            "created_memory_id": None,
        }

    if action_type == "log_meal":
        return {
            "previous_schedule_item": snapshot_schedule_item(
                _today_schedule_item(db, user_id, "meal")
            ),
            "created_meal_id": None,
        }

    if action_type == "log_hydration":
        return {
            "previous_schedule_item": snapshot_schedule_item(
                _today_schedule_item(db, user_id, "hydration")
            ),
            "created_hydration_id": None,
        }

    if action_type == "schedule_reminder":
        return {"created_task_id": None}

    if action_type == "create_challenge":
        return {"created_challenge_id": None}

    return {}
