"""Training analytics helpers: 7-day muscle volume, Epley 1RM, consistency, and skill trees."""

from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any, Final
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import InvalidTimezoneError, ensure_utc, validate_iana_timezone
from app.modules.fitness.catalog import seed_exercise_library
from app.modules.fitness.models import ActivitySession, Exercise, WorkoutSession, WorkoutSet
from app.modules.identity.models import UserProfile

SKILL_TREE_CHAINS: Final[tuple[str, ...]] = (
    "pushups",
    "pullups",
    "dips",
    "squat_pistol",
    "hinge_bridge",
    "core_hold",
    "handstand",
    "planche_lever",
)


def resolve_user_tz(db: Session, user_id: str) -> ZoneInfo:
    """Resolve the user's configured IANA timezone with Asia/Kolkata default."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    try:
        return ZoneInfo(validate_iana_timezone(profile.timezone if profile else "Asia/Kolkata"))
    except InvalidTimezoneError:
        return ZoneInfo("UTC")


def _build_skill_trees(
    all_ex: list[Exercise], completed_sets: list[WorkoutSet]
) -> dict[str, dict[str, Any]]:
    stats_by_name: dict[str, dict[str, int]] = defaultdict(
        lambda: {"best_reps": 0, "best_hold_seconds": 0, "sets": 0}
    )
    completed_ids: set[str] = set()
    for wset in completed_sets:
        key = wset.exercise_name.strip().lower()
        stats_by_name[key]["sets"] += 1
        stats_by_name[key]["best_reps"] = max(stats_by_name[key]["best_reps"], int(wset.reps))
        stats_by_name[key]["best_hold_seconds"] = max(
            stats_by_name[key]["best_hold_seconds"], int(wset.duration_seconds)
        )
        if wset.exercise_id:
            completed_ids.add(wset.exercise_id)

    trees: dict[str, dict[str, Any]] = {}
    for chain in SKILL_TREE_CHAINS:
        rungs = sorted(
            [ex for ex in all_ex if ex.progression_chain == chain],
            key=lambda item: (item.progression_order, item.name),
        )
        max_done: int | None = None
        rung_flags: list[tuple[Exercise, bool]] = []
        for ex in rungs:
            done = ex.id in completed_ids or ex.name.lower() in stats_by_name
            if done:
                max_done = (
                    ex.progression_order if max_done is None else max(max_done, ex.progression_order)
                )
            rung_flags.append((ex, done))

        first_order = rungs[0].progression_order if rungs else 1
        unlock_ceiling = max(1, first_order) if max_done is None else max(1, max_done + 1)
        items = [
            {
                "exercise_id": ex.id,
                "name": ex.name,
                "progression_order": ex.progression_order,
                "difficulty": ex.difficulty,
                "suggested_reps": ex.suggested_reps,
                "unlocked": ex.progression_order <= unlock_ceiling or done,
                "completed": done,
                "best_reps": stats_by_name.get(ex.name.lower(), {}).get("best_reps", 0),
                "best_hold_seconds": stats_by_name.get(ex.name.lower(), {}).get(
                    "best_hold_seconds", 0
                ),
            }
            for ex, done in rung_flags
        ]
        trees[chain] = {
            "chain": chain,
            "completed_count": sum(1 for item in items if item["completed"]),
            "total_rungs": len(items),
            "rungs": items,
        }
    return trees


def compute_training_analytics(db: Session, user_id: str, days: int = 30) -> dict[str, Any]:
    """Compute 7-day primary muscle volume, best Epley 1RMs, consistency dates, and skill trees."""
    seed_exercise_library(db)
    tz = resolve_user_tz(db, user_id)
    local_today = datetime.now(tz).date()
    week_start = local_today - timedelta(days=6)
    window_start = local_today - timedelta(days=days - 1)

    all_ex = list(db.scalars(select(Exercise)).all())
    by_id = {ex.id: ex for ex in all_ex}
    by_name = {ex.name.lower(): ex for ex in all_ex}

    completed_sessions = list(
        db.scalars(
            select(WorkoutSession).where(
                WorkoutSession.user_id == user_id, WorkoutSession.status == "completed"
            )
        ).all()
    )
    sess_by_id = {s.id: s for s in completed_sessions}
    completed_sets = (
        list(
            db.scalars(
                select(WorkoutSet).where(
                    WorkoutSet.session_id.in_(list(sess_by_id)),
                    WorkoutSet.completed.is_(True),
                )
            ).all()
        )
        if sess_by_id
        else []
    )

    muscle_counts: dict[str, int] = defaultdict(int)
    estimated_1rms: dict[str, dict[str, Any]] = {}
    active_dates: set[str] = set()

    for sess in completed_sessions:
        comp_utc = ensure_utc(sess.completed_at)
        s_date = comp_utc.astimezone(tz).date() if comp_utc is not None else sess.scheduled_date
        if window_start <= s_date <= local_today:
            active_dates.add(s_date.isoformat())

    for wset in completed_sets:
        sess = sess_by_id[wset.session_id]
        comp_utc = ensure_utc(sess.completed_at)
        s_date = comp_utc.astimezone(tz).date() if comp_utc is not None else sess.scheduled_date
        if week_start <= s_date <= local_today:
            ex = (by_id.get(wset.exercise_id) if wset.exercise_id else None) or by_name.get(
                wset.exercise_name.strip().lower()
            )
            if ex and ex.muscle_groups:
                muscle_counts[ex.muscle_groups[0]] += 1
        if window_start <= s_date <= local_today and wset.weight_kg > 0 and 1 <= wset.reps <= 20:
            e1rm = round(wset.weight_kg * (1 + wset.reps / 30.0), 1)
            prev = estimated_1rms.get(wset.exercise_name)
            if prev is None or e1rm > prev["estimated_1rm_kg"]:
                estimated_1rms[wset.exercise_name] = {
                    "exercise_name": wset.exercise_name,
                    "estimated_1rm_kg": e1rm,
                    "weight_kg": wset.weight_kg,
                    "reps": wset.reps,
                    "formula": "epley",
                }

    act_rows = list(
        db.scalars(
            select(ActivitySession).where(
                ActivitySession.user_id == user_id,
                ActivitySession.activity_type.in_(["workout", "running", "cycling", "walking", "yoga"]),
            )
        ).all()
    )
    for act in act_rows:
        rec_utc = ensure_utc(act.recorded_at)
        if rec_utc is not None:
            a_date = rec_utc.astimezone(tz).date()
            if window_start <= a_date <= local_today:
                active_dates.add(a_date.isoformat())

    weekly_set_volume = {
        muscle: {
            "sets": cnt,
            "completed_sets": cnt,
            "recommended_min_sets": 10,
            "recommended_max_sets": 20,
            "recommended_range": "10-20 sets/wk",
            "status": "optimal" if 10 <= cnt <= 20 else ("high" if cnt > 20 else "building"),
        }
        for muscle, cnt in sorted(muscle_counts.items())
    }

    return {
        "days": days,
        "timezone": tz.key,
        "acsm_volume_guidance": "10-20 sets/wk per primary muscle group",
        "weekly_set_volume": weekly_set_volume,
        "estimated_1rms": estimated_1rms,
        "consistency_calendar": sorted(active_dates),
        "calisthenics_skill_trees": _build_skill_trees(all_ex, completed_sets),
        "source_ids": ["acsm-rt-2026", "acsm-progression-2009"],
    }
