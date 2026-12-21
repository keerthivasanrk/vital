"""Workout plan proposal, confirmation, and active-plan Today lookup."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds
from app.modules.fitness.catalog import build_split_plan_days, seed_exercise_library
from app.modules.fitness.models import WorkoutPlan, WorkoutSession
from app.modules.fitness.planner_service import sync_today_schedule_item
from app.modules.fitness.schemas import WorkoutGenerateRequest
from app.modules.health.models import UserGoal
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserPreference, UserProfile


def generate_workout_plan(
    db: Session, user: User, payload: WorkoutGenerateRequest, *, force_apply: bool = False
) -> dict[str, Any]:
    """Generate a multi-day workout proposal or confirm and apply it atomically."""
    require_health_consent(db, user.id)
    seed_exercise_library(db)
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    goal = db.scalar(
        select(UserGoal).where(UserGoal.user_id == user.id, UserGoal.is_active.is_(True))
    )
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    local_today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")

    primary_obj = goal.primary_objective if goal else "general_fitness"
    style = payload.training_style
    if not style:
        if primary_obj == "calisthenics":
            style = "calisthenics"
        elif prefs and prefs.gym_available:
            style = "gym"
        else:
            style = "home"

    session_minutes = payload.session_minutes or (prefs.available_workout_minutes if prefs else 45)
    include_mobility = bool(
        goal and any(s in {"improve_flexibility", "improve_mobility"} for s in goal.secondary_objectives)
    )
    plan_days = build_split_plan_days(
        db,
        style=style,
        weekly_days=payload.weekly_days,
        baseline=payload.calisthenics_baseline,
        include_mobility=include_mobility,
    )
    plan_title = f"VITAL {style.title()} Plan ({primary_obj.replace('_', ' ').title()})"

    current_plan = db.scalar(
        select(WorkoutPlan)
        .where(WorkoutPlan.user_id == user.id, WorkoutPlan.is_active.is_(True))
        .order_by(desc(WorkoutPlan.created_at))
    )
    unstarted_today = list(
        db.scalars(
            select(WorkoutSession).where(
                WorkoutSession.user_id == user.id,
                WorkoutSession.scheduled_date == local_today,
                WorkoutSession.status.in_(["scheduled", "rescheduled"]),
                WorkoutSession.started_at.is_(None),
            )
        ).all()
    )

    should_apply = force_apply or ((not payload.preview_only) and (payload.confirm is not False))
    if not should_apply:
        return {
            "status": "proposal",
            "applied": False,
            "proposal": {
                "title": plan_title,
                "primary_objective": primary_obj,
                "training_style": style,
                "weekly_days": payload.weekly_days,
                "session_minutes": session_minutes,
                "plan_structure": plan_days,
            },
            "diff": {
                "replaces_plan_id": current_plan.id if current_plan else None,
                "replaces_plan_title": current_plan.title if current_plan else None,
                "previous_training_style": current_plan.training_style if current_plan else None,
                "new_training_style": style,
                "previous_weekly_days": current_plan.weekly_days if current_plan else None,
                "new_weekly_days": payload.weekly_days,
                "cancels_today_session_ids": [s.id for s in unstarted_today],
            },
        }

    for old in db.scalars(
        select(WorkoutPlan).where(WorkoutPlan.user_id == user.id, WorkoutPlan.is_active.is_(True))
    ).all():
        old.is_active = False

    for old_sess in unstarted_today:
        old_sess.status = "cancelled"

    plan = WorkoutPlan(
        user_id=user.id,
        title=plan_title,
        primary_objective=primary_obj,
        training_style=style,
        weekly_days=payload.weekly_days,
        session_minutes=session_minutes,
        plan_structure=plan_days,
        is_active=True,
    )
    db.add(plan)
    db.flush()

    today_session = WorkoutSession(
        user_id=user.id,
        plan_id=plan.id,
        scheduled_date=local_today,
        title=plan_days[0]["focus"],
        training_style=style,
        planned_exercises=plan_days[0]["exercises"],
        status="scheduled",
    )
    db.add(today_session)
    db.flush()

    sync_today_schedule_item(
        db,
        user,
        activity_type="workout",
        title=f"Workout: {today_session.title}",
        details_patch={
            "workout_session_id": today_session.id,
            "plan_id": plan.id,
            "training_style": style,
        },
        commit=False,
    )

    db.commit()
    db.refresh(plan)
    db.refresh(today_session)
    return {
        "status": "confirmed",
        "applied": True,
        "plan": {
            "id": plan.id,
            "title": plan.title,
            "training_style": plan.training_style,
            "weekly_days": plan.weekly_days,
            "session_minutes": plan.session_minutes,
            "plan_structure": plan.plan_structure,
        },
        "today_session_id": today_session.id,
    }


def get_today_workout_session(db: Session, user: User) -> WorkoutSession | None:
    """Return today's active-plan WorkoutSession in the user's IANA timezone."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    session = db.scalar(
        select(WorkoutSession)
        .join(WorkoutPlan, WorkoutPlan.id == WorkoutSession.plan_id)
        .where(
            WorkoutSession.user_id == user.id,
            WorkoutSession.scheduled_date == today,
            WorkoutPlan.is_active.is_(True),
            WorkoutSession.status != "cancelled",
        )
        .order_by(desc(WorkoutPlan.created_at))
    )
    if session is not None:
        return session

    return db.scalar(
        select(WorkoutSession)
        .where(
            WorkoutSession.user_id == user.id,
            WorkoutSession.scheduled_date == today,
            WorkoutSession.plan_id.is_(None),
            WorkoutSession.status != "cancelled",
        )
        .order_by(desc(WorkoutSession.started_at))
    )
