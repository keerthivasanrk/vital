"""SQL queries for Phase 10 Admin North Star 7-day activity and cohort retention metrics."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.identity.models import User, UserPreference
from app.modules.nutrition.models import Meal
from app.modules.platform.schemas_analytics import NorthStarMetrics, RetentionMetrics


@dataclass(frozen=True, slots=True)
class UserCohortRow:
    """Minimal user metadata required for activation funnel and cohort retention calculations."""

    id: str
    is_active: bool
    onboarding_completed: bool
    created_at: datetime
    last_login_at: datetime | None


@dataclass(frozen=True, slots=True)
class ActivityAggregate:
    """Combined 7-day North Star activity and all-time retention signal snapshots."""

    north_star: NorthStarMetrics
    first_meal_users: set[str]
    first_workout_users: set[str]
    latest_activity: dict[str, datetime]
    workout_styles_by_user: dict[str, set[str]]


def pct(numerator: int, denominator: int) -> float:
    """Compute a percentage rounded to 2 decimals with zero-denominator guard."""
    return round((numerator / denominator) * 100.0, 2) if denominator > 0 else 0.0


def _update_latest(latest: dict[str, datetime], user_id: str, candidate: datetime | None) -> None:
    if candidate is None:
        return
    prev = latest.get(user_id)
    if prev is None or candidate > prev:
        latest[user_id] = candidate


def fetch_non_deleted_users(db: Session, now_utc: datetime) -> list[UserCohortRow]:
    """Load all non-deleted users with UTC-normalized timestamps."""
    rows = db.execute(
        select(
            User.id, User.is_active, User.onboarding_completed, User.created_at, User.last_login_at
        ).where(User.deleted_at.is_(None))
    ).all()
    return [
        UserCohortRow(
            id=str(uid),
            is_active=bool(is_active),
            onboarding_completed=bool(onboarded),
            created_at=ensure_utc(created_at) or now_utc,
            last_login_at=ensure_utc(last_login),
        )
        for uid, is_active, onboarded, created_at, last_login in rows
    ]


def collect_activity_signals(
    db: Session, valid_user_ids: set[str], now_utc: datetime
) -> ActivityAggregate:
    """Aggregate 7-day healthy days across meals, completed workouts, and water/activity logs."""
    today_utc = now_utc.date()
    start_date = today_utc - timedelta(days=6)
    healthy_days: set[tuple[str, date]] = set()
    first_meal_users: set[str] = set()
    first_workout_users: set[str] = set()
    latest_activity: dict[str, datetime] = {}
    workout_styles: dict[str, set[str]] = {}

    for uid, logged_at in db.execute(select(Meal.user_id, Meal.logged_at)).all():
        if uid not in valid_user_ids:
            continue
        first_meal_users.add(uid)
        dt = ensure_utc(logged_at)
        _update_latest(latest_activity, uid, dt)
        if dt is not None and start_date <= dt.date() <= today_utc:
            healthy_days.add((uid, dt.date()))

    ws_rows = db.execute(
        select(
            WorkoutSession.user_id,
            WorkoutSession.completed_at,
            WorkoutSession.scheduled_date,
            WorkoutSession.training_style,
        ).where(WorkoutSession.status == "completed")
    ).all()
    for uid, completed_at, sched_date, style in ws_rows:
        if uid not in valid_user_ids:
            continue
        first_workout_users.add(uid)
        if style and style.strip():
            workout_styles.setdefault(uid, set()).add(style.strip().lower())
        dt = ensure_utc(completed_at) or datetime.combine(sched_date, time.max, tzinfo=UTC)
        _update_latest(latest_activity, uid, dt)
        if start_date <= dt.date() <= today_utc:
            healthy_days.add((uid, dt.date()))

    for uid, rec_at in db.execute(select(ActivitySession.user_id, ActivitySession.recorded_at)).all():
        if uid not in valid_user_ids:
            continue
        dt = ensure_utc(rec_at)
        _update_latest(latest_activity, uid, dt)
        if dt is not None and start_date <= dt.date() <= today_utc:
            healthy_days.add((uid, dt.date()))

    active_7d = len({uid for uid, _ in healthy_days})
    total_days_7d = len(healthy_days)
    avg_days = round(total_days_7d / active_7d, 2) if active_7d > 0 else 0.0
    return ActivityAggregate(
        north_star=NorthStarMetrics(
            weekly_healthy_days_avg=avg_days,
            active_healthy_users_7d=active_7d,
            total_healthy_days_7d=total_days_7d,
        ),
        first_meal_users=first_meal_users,
        first_workout_users=first_workout_users,
        latest_activity=latest_activity,
        workout_styles_by_user=workout_styles,
    )


def _cohort_retention(
    users: list[UserCohortRow], latest_activity: dict[str, datetime], now_utc: datetime, days: int
) -> tuple[float, int]:
    threshold = timedelta(days=days)
    cohort = [u for u in users if (now_utc - u.created_at) >= threshold]
    retained = 0
    for u in cohort:
        candidates = [ts for ts in (u.last_login_at, latest_activity.get(u.id)) if ts is not None]
        if candidates and (max(candidates) - u.created_at) >= threshold:
            retained += 1
    return pct(retained, len(cohort)), len(cohort)


def compute_retention_metrics(
    db: Session,
    users: list[UserCohortRow],
    valid_user_ids: set[str],
    activity: ActivityAggregate,
    now_utc: datetime,
) -> RetentionMetrics:
    """Compute D1, D7, and D30 retention cohorts and user modality breakdown."""
    d1_pct, d1_size = _cohort_retention(users, activity.latest_activity, now_utc, 1)
    d7_pct, d7_size = _cohort_retention(users, activity.latest_activity, now_utc, 7)
    d30_pct, d30_size = _cohort_retention(users, activity.latest_activity, now_utc, 30)

    prefs_by_user: dict[str, set[str]] = {}
    for uid, mods in db.execute(select(UserPreference.user_id, UserPreference.modalities)).all():
        if uid in valid_user_ids and isinstance(mods, list):
            cleaned = {str(item).strip().lower() for item in mods if str(item).strip()}
            if cleaned:
                prefs_by_user[uid] = cleaned

    counts: dict[str, int] = {}
    for uid in valid_user_ids:
        user_mods = prefs_by_user.get(uid) or activity.workout_styles_by_user.get(uid, set())
        for mod in user_mods:
            counts[mod] = counts.get(mod, 0) + 1

    return RetentionMetrics(
        d1_pct=d1_pct, d1_cohort_size=d1_size,
        d7_pct=d7_pct, d7_cohort_size=d7_size,
        d30_pct=d30_pct, d30_cohort_size=d30_size,
        modality_breakdown=dict(sorted(counts.items())),
    )
