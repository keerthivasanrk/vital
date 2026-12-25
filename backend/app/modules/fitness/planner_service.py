"""Daily planner mutations: rescheduling, adapting, completing, and skipping missions."""

from datetime import timedelta
from typing import Any, assert_never

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.fitness.models import DailyScheduleItem, WorkoutPlan, WorkoutSession
from app.modules.fitness.plan_service import rebalance_active_plan_sessions
from app.modules.fitness.schedule_queries import (
    MissionDisplayStatus,
    get_or_generate_daily_schedule,
    sync_today_schedule_item,
)
from app.modules.fitness.schemas import RescheduleRequest
from app.modules.gamification.service import award_t0_self_report_xp
from app.modules.gamification.xp_rules import PLANNER_ACTIVITY_TO_XP_CODE
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User

__all__ = [
    "MissionDisplayStatus",
    "complete_schedule_item",
    "dynamic_reschedule",
    "get_or_generate_daily_schedule",
    "skip_schedule_item",
    "sync_today_schedule_item",
]


def dynamic_reschedule(db: Session, user: User, payload: RescheduleRequest) -> dict[str, Any]:
    """Adapt a daily schedule item via reschedule, shorter express session, or recovery day."""
    require_health_consent(db, user.id)
    item = db.get(DailyScheduleItem, payload.schedule_item_id)
    if not item or item.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="schedule_item_not_found",
            title="Schedule Item Not Found",
            detail="Schedule item not found.",
        )

    match payload.action:
        case "reschedule":
            if payload.new_time:
                item.scheduled_time = payload.new_time
            item.schedule_date = payload.target_date or (item.schedule_date + timedelta(days=1))
            item.status = MissionDisplayStatus.ADAPTED.value
            item.details = {**(item.details or {}), "rescheduled": True}
        case "shorter_session":
            marker = "20-min Express Home Session"
            if marker not in item.title:
                item.title = f"{item.title} ({marker})"
            item.status = MissionDisplayStatus.ADAPTED.value
            item.details = {**(item.details or {}), "express_minutes": 20}
        case "recovery_day":
            item.activity_type = "recovery"
            item.title = "Active Recovery & Mobility Day"
            item.status = MissionDisplayStatus.ADAPTED.value
            item.details = {**(item.details or {}), "recovery_day": True}
        case "update_weekly_plan":
            rebalance_start = payload.target_date or (item.schedule_date + timedelta(days=1))
            rebalanced_ids = rebalance_active_plan_sessions(
                db, user.id, from_date=item.schedule_date, target_start_date=rebalance_start
            )
            item.schedule_date = rebalance_start
            if payload.new_time:
                item.scheduled_time = payload.new_time
            item.status = MissionDisplayStatus.ADAPTED.value
            item.details = {
                **(item.details or {}),
                "weekly_rebalanced": True,
                "rebalanced_session_ids": rebalanced_ids,
                "rebalanced_count": len(rebalanced_ids),
            }
        case unreachable:
            assert_never(unreachable)

    item.updated_at = utcnow()
    db.commit()
    return {
        "id": item.id,
        "schedule_date": str(item.schedule_date),
        "scheduled_time": item.scheduled_time,
        "activity_type": item.activity_type,
        "title": item.title,
        "status": item.status,
        "details": item.details,
        "updated_at": format_utc_iso(item.updated_at),
    }


def complete_schedule_item(db: Session, user: User, item_id: str) -> dict[str, Any]:
    """Mark a self-paced daily mission complete, syncing workout sessions and awarding capped T0 XP."""
    require_health_consent(db, user.id)
    item = db.get(DailyScheduleItem, item_id)
    if not item or item.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="schedule_item_not_found",
            title="Schedule Item Not Found",
            detail="Schedule item not found.",
        )
    if item.status == MissionDisplayStatus.SKIPPED.value:
        raise VitalAppError(
            status_code=409,
            error_code="invalid_mission_transition",
            title="Invalid Mission Transition",
            detail="Skipped mission cannot be marked completed directly.",
        )
    if item.status == MissionDisplayStatus.DONE.value:
        return {
            "id": item.id,
            "activity_type": item.activity_type,
            "title": item.title,
            "status": item.status,
            "already_completed": True,
            "xp_awarded": 0,
            "verification_tier": "T0_self_report",
            "battle_eligible": False,
            "updated_at": format_utc_iso(item.updated_at),
        }

    item.status = MissionDisplayStatus.DONE.value
    item.updated_at = utcnow()

    if item.activity_type == "workout":
        linked_id = (item.details or {}).get("workout_session_id")
        session = db.get(WorkoutSession, linked_id) if isinstance(linked_id, str) else None
        if session is None:
            session = db.scalar(
                select(WorkoutSession)
                .join(WorkoutPlan, WorkoutPlan.id == WorkoutSession.plan_id)
                .where(
                    WorkoutSession.user_id == user.id,
                    WorkoutSession.scheduled_date == item.schedule_date,
                    WorkoutPlan.is_active.is_(True),
                    WorkoutSession.status != "cancelled",
                )
                .order_by(desc(WorkoutPlan.created_at))
            )
        if session and session.status not in {"completed", "cancelled"}:
            session.status = "completed"
            session.completed_at = utcnow()
            emit_event(
                db,
                event_type="WORKOUT_COMPLETED",
                aggregate_type="workout_session",
                aggregate_id=session.id,
                payload={"user_id": user.id, "source": "planner_complete"},
            )

    xp_code = PLANNER_ACTIVITY_TO_XP_CODE.get(item.activity_type)
    xp_res: dict[str, Any] = {
        "xp_amount": 0,
        "total_xp": None,
        "verification_tier": "T0_self_report",
    }
    if xp_code:
        xp_res = award_t0_self_report_xp(
            db,
            user_id=user.id,
            activity_code=xp_code,
            source_event_key=f"planner_t0:{item.id}",
            commit=False,
        )

    db.commit()
    return {
        "id": item.id,
        "activity_type": item.activity_type,
        "title": item.title,
        "status": item.status,
        "already_completed": False,
        "xp_awarded": xp_res.get("xp_amount", 0),
        "total_xp": xp_res.get("total_xp"),
        "verification_tier": xp_res.get("verification_tier", "T0_self_report"),
        "battle_eligible": False,
        "xp_rule": (
            "T0 self-report completion awards capped base XP (not Battle-eligible); "
            "sensor or verified camera captures unlock higher Battle-eligible XP."
        ),
        "updated_at": format_utc_iso(item.updated_at),
    }


def skip_schedule_item(db: Session, user: User, item_id: str) -> dict[str, Any]:
    """Mark an uncompleted daily mission as skipped with no shame penalty."""
    require_health_consent(db, user.id)
    item = db.get(DailyScheduleItem, item_id)
    if not item or item.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="schedule_item_not_found",
            title="Schedule Item Not Found",
            detail="Schedule item not found.",
        )
    if item.status == MissionDisplayStatus.DONE.value:
        raise VitalAppError(
            status_code=409,
            error_code="invalid_mission_transition",
            title="Mission Already Completed",
            detail="Completed missions cannot be marked skipped.",
        )

    item.status = MissionDisplayStatus.SKIPPED.value
    item.updated_at = utcnow()
    if item.activity_type == "workout":
        linked_id = (item.details or {}).get("workout_session_id")
        session = db.get(WorkoutSession, linked_id) if isinstance(linked_id, str) else None
        if session and session.user_id == user.id and session.status not in {"completed", "cancelled"}:
            session.status = "skipped"

    db.commit()
    return {
        "id": item.id,
        "activity_type": item.activity_type,
        "title": item.title,
        "status": item.status,
        "updated_at": format_utc_iso(item.updated_at),
    }
