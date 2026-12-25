"""Workout plan proposal, confirmation, multi-day week materialization, and Today lookup."""

from datetime import date, timedelta
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds
from app.modules.fitness.catalog import build_split_plan_days, seed_exercise_library
from app.modules.fitness.models import WorkoutPlan, WorkoutSession
from app.modules.fitness.models_recovery import ReadinessCheckin
from app.modules.fitness.progression_engine import apply_deload_to_days
from app.modules.fitness.schedule_queries import sync_today_schedule_item
from app.modules.fitness.schemas import WorkoutGenerateRequest
from app.modules.health.models import UserGoal
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserPreference, UserProfile


def compute_week_day_offsets(count: int) -> list[int]:
    """Spread `count` sessions cleanly across a 7-day window starting on day 0."""
    if count <= 1:
        return [0] if count == 1 else []
    if count <= 7:
        return [round(i * 6 / (count - 1)) for i in range(count)]
    return list(range(count))


def rebalance_active_plan_sessions(
    db: Session, user_id: str, *, from_date: date, target_start_date: date
) -> list[str]:
    """Rebalance future unstarted sessions for the active workout plan across the week."""
    active_plan = db.scalar(
        select(WorkoutPlan).where(WorkoutPlan.user_id == user_id, WorkoutPlan.is_active.is_(True)).order_by(desc(WorkoutPlan.created_at))
    )
    if active_plan is None:
        return []
    sessions = list(
        db.scalars(
            select(WorkoutSession)
            .where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.plan_id == active_plan.id,
                WorkoutSession.scheduled_date >= from_date,
                WorkoutSession.status.in_(["scheduled", "rescheduled"]),
                WorkoutSession.started_at.is_(None),
            )
            .order_by(WorkoutSession.scheduled_date.asc(), WorkoutSession.id.asc())
        ).all()
    )
    rebalanced_ids: list[str] = []
    for sess, offset in zip(sessions, compute_week_day_offsets(len(sessions)), strict=False):
        sess.scheduled_date = target_start_date + timedelta(days=offset)
        sess.status = "rescheduled"
        rebalanced_ids.append(sess.id)
    return rebalanced_ids


def _resolve_readiness_adjustment(db: Session, user_id: str, local_today: date) -> dict[str, Any] | None:
    readiness = db.scalar(
        select(ReadinessCheckin)
        .where(ReadinessCheckin.user_id == user_id, ReadinessCheckin.checkin_date == local_today)
        .order_by(ReadinessCheckin.created_at.desc())
    )
    if readiness is None or readiness.band != "recover":
        return None
    return {
        "band": readiness.band,
        "score": readiness.score,
        "recommendation": readiness.recommendation,
        "suggested_action": "deload_or_recovery",
        "hint": "Readiness is in the recover band (< 45) today; consider deload volume or recovery.",
    }


def generate_workout_plan(
    db: Session, user: User, payload: WorkoutGenerateRequest, *, force_apply: bool = False
) -> dict[str, Any]:
    """Generate a multi-day workout proposal or confirm and materialize weekly sessions."""
    require_health_consent(db, user.id)
    seed_exercise_library(db)
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    goal = db.scalar(select(UserGoal).where(UserGoal.user_id == user.id, UserGoal.is_active.is_(True)))
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")

    primary_obj = goal.primary_objective if goal else "general_fitness"
    style = payload.training_style or ("calisthenics" if primary_obj == "calisthenics" else ("gym" if prefs and prefs.gym_available else "home"))
    session_minutes = payload.session_minutes or (prefs.available_workout_minutes if prefs else 45)
    include_mobility = bool(goal and any(s in {"improve_flexibility", "improve_mobility"} for s in goal.secondary_objectives))
    is_deload = payload.is_deload if payload.is_deload is not None else (payload.week_number % 4 == 0)
    readiness_hint = _resolve_readiness_adjustment(db, user.id, local_today)

    raw_days = build_split_plan_days(
        db, style=style, weekly_days=payload.weekly_days, baseline=payload.calisthenics_baseline, include_mobility=include_mobility
    )
    plan_days = apply_deload_to_days(raw_days, is_deload=is_deload)
    plan_title = f"VITAL {style.title()} Plan ({primary_obj.replace('_', ' ').title()})"
    current_plan = db.scalar(select(WorkoutPlan).where(WorkoutPlan.user_id == user.id, WorkoutPlan.is_active.is_(True)).order_by(desc(WorkoutPlan.created_at)))
    unstarted_future = list(
        db.scalars(
            select(WorkoutSession).where(
                WorkoutSession.user_id == user.id,
                WorkoutSession.scheduled_date >= local_today,
                WorkoutSession.status.in_(["scheduled", "rescheduled"]),
                WorkoutSession.started_at.is_(None),
            )
        ).all()
    )

    if not (force_apply or ((not payload.preview_only) and (payload.confirm is not False))):
        return {
            "status": "proposal",
            "applied": False,
            "week_number": payload.week_number,
            "is_deload": is_deload,
            "readiness_adjustment": readiness_hint,
            "proposal": {
                "title": plan_title,
                "primary_objective": primary_obj,
                "training_style": style,
                "weekly_days": payload.weekly_days,
                "session_minutes": session_minutes,
                "is_deload": is_deload,
                "plan_structure": plan_days,
            },
            "diff": {
                "replaces_plan_id": current_plan.id if current_plan else None,
                "replaces_plan_title": current_plan.title if current_plan else None,
                "previous_training_style": current_plan.training_style if current_plan else None,
                "new_training_style": style,
                "previous_weekly_days": current_plan.weekly_days if current_plan else None,
                "new_weekly_days": payload.weekly_days,
                "cancels_today_session_ids": [s.id for s in unstarted_future if s.scheduled_date == local_today],
                "cancels_future_session_ids": [s.id for s in unstarted_future],
            },
        }

    for old in db.scalars(select(WorkoutPlan).where(WorkoutPlan.user_id == user.id, WorkoutPlan.is_active.is_(True))).all():
        old.is_active = False
    for old_sess in unstarted_future:
        old_sess.status = "cancelled"

    plan = WorkoutPlan(
        user_id=user.id, title=plan_title, primary_objective=primary_obj, training_style=style,
        weekly_days=payload.weekly_days, session_minutes=session_minutes, plan_structure=plan_days, is_active=True,
    )
    db.add(plan)
    db.flush()

    created_sessions: list[WorkoutSession] = []
    for day_plan, offset in zip(plan_days, compute_week_day_offsets(len(plan_days)), strict=False):
        ws = WorkoutSession(
            user_id=user.id, plan_id=plan.id, scheduled_date=local_today + timedelta(days=offset),
            title=day_plan["focus"], training_style=style, planned_exercises=day_plan["exercises"],
            status="scheduled", is_deload=is_deload, readiness_adjusted=(readiness_hint is not None and offset == 0),
        )
        db.add(ws)
        created_sessions.append(ws)
    db.flush()

    today_session = created_sessions[0]
    sync_today_schedule_item(
        db, user, activity_type="workout", title=f"Workout: {today_session.title}",
        details_patch={"workout_session_id": today_session.id, "plan_id": plan.id, "training_style": style}, commit=False,
    )
    db.commit()
    db.refresh(plan)
    db.refresh(today_session)
    return {
        "status": "confirmed",
        "applied": True,
        "week_number": payload.week_number,
        "is_deload": is_deload,
        "readiness_adjustment": readiness_hint,
        "plan": {
            "id": plan.id, "title": plan.title, "training_style": plan.training_style,
            "weekly_days": plan.weekly_days, "session_minutes": plan.session_minutes, "plan_structure": plan.plan_structure,
        },
        "today_session_id": today_session.id,
        "weekly_session_ids": [s.id for s in created_sessions],
    }


def get_today_workout_session(db: Session, user: User) -> WorkoutSession | None:
    """Return today's active-plan WorkoutSession in the user's IANA timezone."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    session = db.scalar(
        select(WorkoutSession)
        .join(WorkoutPlan, WorkoutPlan.id == WorkoutSession.plan_id)
        .where(WorkoutSession.user_id == user.id, WorkoutSession.scheduled_date == today, WorkoutPlan.is_active.is_(True), WorkoutSession.status != "cancelled")
        .order_by(desc(WorkoutPlan.created_at))
    )
    if session is not None:
        return session
    return db.scalar(
        select(WorkoutSession)
        .where(WorkoutSession.user_id == user.id, WorkoutSession.scheduled_date == today, WorkoutSession.plan_id.is_(None), WorkoutSession.status != "cancelled")
        .order_by(desc(WorkoutSession.started_at))
    )
