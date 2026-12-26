"""Rollback restoration handlers for committed VitaActionPreview mutations."""

from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.coach.models import CoachMemory
from app.modules.coach.models_v2 import VitaActionPreview
from app.modules.fitness.models import (
    ActivitySession,
    DailyScheduleItem,
    WorkoutPlan,
    WorkoutSession,
)
from app.modules.gamification.models import Challenge, ChallengeMember
from app.modules.health.models import HealthTarget, UserGoal
from app.modules.identity.models import User, UserPreference
from app.modules.nutrition.models import Meal
from app.modules.platform.models import ScheduledTask


def restore_schedule_item(db: Session, snap: dict[str, Any] | None) -> None:
    """Restore a DailyScheduleItem row from its pre-change snapshot."""
    if not snap or not snap.get("existed"):
        return
    item = db.get(DailyScheduleItem, str(snap.get("id", "")))
    if item is None:
        return
    item.schedule_date = date.fromisoformat(str(snap["schedule_date"]))
    item.scheduled_time = str(snap["scheduled_time"])
    item.activity_type = str(snap["activity_type"])
    item.title = str(snap["title"])
    item.status = str(snap["status"])
    item.details = dict(snap.get("details") or {})


def undo_preview_action(db: Session, user: User, preview: VitaActionPreview) -> dict[str, Any]:
    """Restore pre-change state from rollback_payload_json for a committed VitaActionPreview."""
    rb = dict(preview.rollback_payload_json or {})
    atype = preview.action_type

    if atype == "generate_workout":
        if rb.get("created_plan_id"):
            plan = db.get(WorkoutPlan, str(rb["created_plan_id"]))
            if plan and plan.user_id == user.id:
                plan.is_active = False
        for sid in rb.get("created_session_ids", []):
            ws = db.get(WorkoutSession, str(sid))
            if ws and ws.user_id == user.id:
                ws.status = "cancelled"
        if rb.get("previous_active_plan_id"):
            prev_plan = db.get(WorkoutPlan, str(rb["previous_active_plan_id"]))
            if prev_plan and prev_plan.user_id == user.id:
                prev_plan.is_active = True
        for row in rb.get("previous_session_states", []):
            ws = db.get(WorkoutSession, str(row["id"]))
            if ws and ws.user_id == user.id:
                ws.status = str(row["status"])
        restore_schedule_item(db, rb.get("previous_schedule_item"))
        return {"restored_plan_id": rb.get("previous_active_plan_id")}

    if atype == "switch_workout_home":
        ws = db.get(WorkoutSession, str(rb.get("session_id", "")))
        if ws and ws.user_id == user.id:
            if rb.get("previous_title") is not None:
                ws.title = str(rb["previous_title"])
            if rb.get("previous_training_style") is not None:
                ws.training_style = str(rb["previous_training_style"])
            ws.planned_exercises = list(rb.get("previous_planned_exercises") or [])
        restore_schedule_item(db, rb.get("previous_schedule_item"))
        return {"restored_session_id": rb.get("session_id")}

    if atype == "adapt_schedule":
        restore_schedule_item(db, rb.get("previous_schedule_item"))
        for row in rb.get("previous_session_dates", []):
            ws = db.get(WorkoutSession, str(row["id"]))
            if ws and ws.user_id == user.id:
                ws.scheduled_date = date.fromisoformat(str(row["scheduled_date"]))
                ws.status = str(row["status"])
        return {"restored_schedule": True}

    if atype == "activate_recovery_day":
        snap = rb.get("previous_schedule_item") or {}
        if snap.get("existed"):
            restore_schedule_item(db, snap)
        else:
            rec = (
                db.get(DailyScheduleItem, str(rb["created_schedule_item_id"]))
                if rb.get("created_schedule_item_id")
                else None
            ) or db.scalar(
                select(DailyScheduleItem).where(
                    DailyScheduleItem.user_id == user.id,
                    DailyScheduleItem.activity_type == "recovery",
                    DailyScheduleItem.title == "Planned Recovery Day",
                )
            )
            if rec is not None and rec.user_id == user.id:
                db.delete(rec)
        return {"restored_recovery_day": True}

    if atype in {"update_targets", "reset_targets", "update_goal"}:
        for row in db.scalars(
            select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
        ).all():
            row.is_active = False
        if rb.get("previous_target_id"):
            prev_t = db.get(HealthTarget, str(rb["previous_target_id"]))
            if prev_t and prev_t.user_id == user.id:
                prev_t.is_active = True
        if atype == "update_goal":
            if rb.get("created_goal_id"):
                cur_g = db.get(UserGoal, str(rb["created_goal_id"]))
                if cur_g and cur_g.user_id == user.id:
                    cur_g.is_active = False
            if rb.get("previous_goal_id"):
                prev_g = db.get(UserGoal, str(rb["previous_goal_id"]))
                if prev_g and prev_g.user_id == user.id:
                    prev_g.is_active = True
        return {"restored_target_id": rb.get("previous_target_id"), "restored_goal_id": rb.get("previous_goal_id")}

    if atype in {"save_memory", "save_diet_preference"}:
        if rb.get("previous_dietary_restrictions") is not None:
            prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
            if prefs is not None:
                prefs.dietary_restrictions = list(rb["previous_dietary_restrictions"])
        if rb.get("memory_existed"):
            mem = db.get(CoachMemory, str(rb.get("previous_memory_id", "")))
            if mem and mem.user_id == user.id:
                mem.memory_value = str(rb["previous_memory_value"])
        elif rb.get("created_memory_id"):
            mem = db.get(CoachMemory, str(rb["created_memory_id"]))
            if mem and mem.user_id == user.id:
                db.delete(mem)
        return {"restored_memory_key": rb.get("memory_key")}

    if atype == "log_meal":
        meal = db.get(Meal, str(rb.get("created_meal_id", "")))
        if meal and meal.user_id == user.id:
            db.delete(meal)
        restore_schedule_item(db, rb.get("previous_schedule_item"))
        return {"deleted_meal_id": rb.get("created_meal_id")}

    if atype == "log_hydration":
        act = db.get(ActivitySession, str(rb.get("created_hydration_id", "")))
        if act and act.user_id == user.id:
            db.delete(act)
        restore_schedule_item(db, rb.get("previous_schedule_item"))
        return {"deleted_hydration_id": rb.get("created_hydration_id")}

    if atype == "schedule_reminder":
        task = db.get(ScheduledTask, str(rb.get("created_task_id", "")))
        if task and task.user_id == user.id:
            db.delete(task)
        return {"deleted_task_id": rb.get("created_task_id")}

    if atype == "create_challenge":
        cid = str(rb.get("created_challenge_id", ""))
        ch = db.get(Challenge, cid)
        if ch and ch.creator_user_id == user.id:
            member = db.scalar(
                select(ChallengeMember).where(
                    ChallengeMember.challenge_id == cid, ChallengeMember.user_id == user.id
                )
            )
            if member is not None:
                db.delete(member)
            others = db.scalar(
                select(ChallengeMember.id).where(
                    ChallengeMember.challenge_id == cid, ChallengeMember.user_id != user.id
                )
            )
            if others is None:
                db.delete(ch)
            else:
                ch.is_active = False
        return {"reverted_challenge_id": cid}

    return {"restored": True}
