"""Deterministic metric collection from domain tables for Trophy evaluation."""

from collections import Counter, defaultdict
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, validate_iana_timezone
from app.modules.fitness.models import (
    ActivitySession,
    DailyScheduleItem,
    PersonalRecord,
    WorkoutSession,
    WorkoutSet,
)
from app.modules.fitness.models_recovery import ReadinessCheckin, RecoverySession, SleepLog
from app.modules.gamification.models import ChallengeMember, Streak, XpLedger
from app.modules.gamification.models_v2 import DailyDropClaim, FlexCardExport
from app.modules.identity.models import UserProfile
from app.modules.nutrition.models import Meal, Recipe
from app.modules.social.models import CommunityMember, Follow, Reaction
from app.modules.verification.models import ActivityEvidence


def _to_local_dt(dt: datetime, tz: ZoneInfo) -> datetime:
    utc_dt = ensure_utc(dt) or datetime.now(UTC)
    return utc_dt.astimezone(tz)


def collect_user_trophy_metrics(db: Session, user_id: str) -> dict[str, int]:
    """Compute all deterministic milestone counters for a user from real domain records."""
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    tz = ZoneInfo(validate_iana_timezone(prof.timezone if prof else "Asia/Kolkata"))

    active_days: set[date] = set()
    pillars_by_day: dict[date, set[str]] = defaultdict(set)
    styles_done: set[str] = set()
    style_counts: Counter[str] = Counter()
    act_counts: Counter[str] = Counter()
    dawn_workout = 0

    workouts = db.scalars(
        select(WorkoutSession).where(
            WorkoutSession.user_id == user_id, WorkoutSession.status == "completed"
        )
    ).all()
    for ws in workouts:
        active_days.add(ws.scheduled_date)
        pillars_by_day[ws.scheduled_date].add("workout")
        styles_done.add(ws.training_style)
        style_counts[ws.training_style] += 1
        if ws.completed_at is not None and 4 <= _to_local_dt(ws.completed_at, tz).hour < 7:
            dawn_workout = 1

    acts = db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all()
    total_steps = 0
    total_distance = 0.0
    hyd_logs = 0
    hyd_ml = 0
    hyd_days: set[date] = set()
    hyd_bevs: set[str] = set()
    night_hyd = 0
    for a in acts:
        loc_dt = _to_local_dt(a.recorded_at, tz)
        loc_d = loc_dt.date()
        if a.activity_type == "hydration" or a.hydration_ml > 0:
            hyd_logs += 1
            hyd_ml += max(0, int(a.hydration_ml))
            hyd_days.add(loc_d)
            active_days.add(loc_d)
            pillars_by_day[loc_d].add("hydration")
            if a.beverage_type:
                hyd_bevs.add(a.beverage_type)
            if loc_dt.hour >= 21:
                night_hyd = 1
        else:
            if a.steps > 0 or a.duration_minutes > 0 or a.distance_km > 0:
                active_days.add(loc_d)
                pillars_by_day[loc_d].add("movement")
            total_steps += max(0, int(a.steps))
            total_distance += max(0.0, float(a.distance_km))
            act_counts[a.activity_type] += 1
            if 4 <= loc_dt.hour < 7 and a.duration_minutes > 0:
                dawn_workout = 1

    meals = db.scalars(select(Meal).where(Meal.user_id == user_id)).all()
    meal_days: set[date] = set()
    protein_meals = 0
    fibre_meals = 0
    for m in meals:
        loc_d = _to_local_dt(m.logged_at, tz).date()
        meal_days.add(loc_d)
        active_days.add(loc_d)
        pillars_by_day[loc_d].add("nutrition")
        if m.total_protein_g >= 20.0:
            protein_meals += 1
        if m.total_fibre_g >= 6.0:
            fibre_meals += 1

    rec_sessions = db.scalars(select(RecoverySession).where(RecoverySession.user_id == user_id)).all()
    for r in rec_sessions:
        loc_d = _to_local_dt(r.completed_at, tz).date()
        active_days.add(loc_d)
        pillars_by_day[loc_d].add("recovery")

    sleep_rows = db.scalars(select(SleepLog).where(SleepLog.user_id == user_id)).all()
    for sl in sleep_rows:
        active_days.add(sl.log_date)
        pillars_by_day[sl.log_date].add("recovery")

    for xp in db.scalars(select(XpLedger).where(XpLedger.user_id == user_id)).all():
        active_days.add(_to_local_dt(xp.created_at, tz).date())

    planned_rest_sched = sum(
        1
        for d in db.scalars(select(DailyScheduleItem).where(DailyScheduleItem.user_id == user_id)).all()
        if bool((d.details or {}).get("is_planned_recovery_day"))
    )
    streaks = db.scalars(select(Streak).where(Streak.user_id == user_id)).all()
    best_streak = max((max(s.longest_count, s.current_count) for s in streaks), default=0)
    planned_rest_cnt = max(planned_rest_sched, max((s.planned_recovery_days for s in streaks), default=0))
    comeback_cnt = 1 if any(s.comeback_message or s.paused_at for s in streaks) else 0

    prs = db.scalars(select(PersonalRecord).where(PersonalRecord.user_id == user_id)).all()
    sets_done = int(
        db.scalar(
            select(func.count(WorkoutSet.id))
            .join(WorkoutSession, WorkoutSet.session_id == WorkoutSession.id)
            .where(WorkoutSession.user_id == user_id, WorkoutSet.completed.is_(True))
        )
        or 0
    )
    cheers_cnt = int(db.scalar(select(func.count(Reaction.id)).where(Reaction.user_id == user_id)) or 0)
    crews_cnt = int(db.scalar(select(func.count(CommunityMember.id)).where(CommunityMember.user_id == user_id)) or 0)
    ver_ev_cnt = int(
        db.scalar(
            select(func.count(ActivityEvidence.id)).where(
                ActivityEvidence.user_id == user_id,
                ActivityEvidence.status == "evidence_accepted",
                ActivityEvidence.is_demo.is_(False),
            )
        )
        or 0
    )

    return {
        "workouts_completed": len(workouts),
        "active_days": len(active_days),
        "best_streak": best_streak,
        "multi_pillar_days": sum(1 for tags in pillars_by_day.values() if len(tags) >= 2),
        "secret_comeback": comeback_cnt,
        "pullup_prs": sum(1 for p in prs if "pull" in p.exercise_name.lower()),
        "workout_sets_completed": sets_done,
        "prs_count": len(prs),
        "calisthenics_completed": style_counts["calisthenics"] + act_counts["calisthenics"],
        "total_steps": total_steps,
        "running_sessions": act_counts["running"],
        "total_distance_km": int(round(total_distance)),
        "cycling_sessions": act_counts["cycling"],
        "yoga_completed": style_counts["yoga"] + act_counts["yoga"],
        "secret_dawn_workout": dawn_workout,
        "meals_logged": len(meals),
        "protein_meals": protein_meals,
        "fibre_meals": fibre_meals,
        "recipes_created": int(db.scalar(select(func.count(Recipe.id)).where(Recipe.user_id == user_id)) or 0),
        "meal_days": len(meal_days),
        "hydration_logs": hyd_logs,
        "hydration_liters": hyd_ml // 1000,
        "hydration_days": len(hyd_days),
        "secret_hydration_explorer": 1 if len(hyd_bevs) >= 2 else 0,
        "chasers_following": int(
            db.scalar(select(func.count(Follow.id)).where(Follow.follower_id == user_id, Follow.status == "accepted")) or 0
        ),
        "cheers_given": cheers_cnt,
        "crews_joined": crews_cnt,
        "battles_joined": int(db.scalar(select(func.count(ChallengeMember.id)).where(ChallengeMember.user_id == user_id)) or 0),
        "flex_cards_exported": int(db.scalar(select(func.count(FlexCardExport.id)).where(FlexCardExport.user_id == user_id)) or 0),
        "secret_kindness_spark": 1 if (cheers_cnt >= 5 and crews_cnt >= 1) else 0,
        "sleep_logs": len(sleep_rows),
        "readiness_checkins": int(db.scalar(select(func.count(ReadinessCheckin.id)).where(ReadinessCheckin.user_id == user_id)) or 0),
        "recovery_sessions": len(rec_sessions),
        "planned_recovery_days": planned_rest_cnt,
        "daily_drops_claimed": int(db.scalar(select(func.count(DailyDropClaim.id)).where(DailyDropClaim.user_id == user_id)) or 0),
        "verified_evidence": ver_ev_cnt,
        "secret_recovery_streak": 1 if (planned_rest_cnt >= 1 and len(rec_sessions) >= 1) else 0,
        "secret_balanced_trio": 1 if any({"workout", "nutrition", "hydration"} <= tags for tags in pillars_by_day.values()) else 0,
        "secret_skill_explorer": 1 if len(styles_done) >= 2 else 0,
        "secret_night_hydration": night_hyd,
    }
