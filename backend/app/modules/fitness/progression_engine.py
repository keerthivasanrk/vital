"""TRAIN v2 periodised deloads, ACSM 2-for-2 double progression, and training analytics."""

import re
from collections import defaultdict
from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.fitness.analytics_helpers import SKILL_TREE_CHAINS, compute_training_analytics
from app.modules.fitness.models import Exercise, WorkoutSession, WorkoutSet

__all__ = [
    "SKILL_TREE_CHAINS",
    "apply_deload_to_days",
    "compute_training_analytics",
    "evaluate_double_progression",
    "parse_rep_target",
]

_LOWER_MUSCLES: Final[frozenset[str]] = frozenset(
    {"quads", "hamstrings", "glutes", "calves", "soleus", "adductors", "hip_flexors", "legs", "posterior_chain"}
)
_LOWER_KEYWORDS: Final[tuple[str, ...]] = (
    "squat", "deadlift", "lunge", "leg press", "leg curl", "leg extension", "hip thrust", "calf", "rdl",
)
_NON_REP_MARKERS: Final[tuple[str, ...]] = (
    "min", "km", "round", "cal", "breath", "pass", "shuttle", "course", "pace", "climb", "step",
)
_RANGE_SEC_RE: Final[re.Pattern[str]] = re.compile(r"^(\d+)\s*-\s*(\d+)\s*s\b")
_SINGLE_SEC_RE: Final[re.Pattern[str]] = re.compile(r"^(\d+)\s*s\b")
_RANGE_REP_RE: Final[re.Pattern[str]] = re.compile(r"^(\d+)\s*-\s*(\d+)(?:\s+each)?\b")
_SINGLE_REP_RE: Final[re.Pattern[str]] = re.compile(r"^(\d+)(?:\s+each)?\b")


def parse_rep_target(raw_reps: str | int | None) -> tuple[str, int | None]:
    """Parse top rep or hold-second target from strings like '8-12', '10-15', or '30-60s'."""
    if isinstance(raw_reps, int):
        return ("reps", raw_reps) if raw_reps > 0 else ("other", None)
    if not isinstance(raw_reps, str):
        return ("other", None)
    text = raw_reps.strip().lower()
    if not text or any(tok in text for tok in _NON_REP_MARKERS):
        return ("other", None)
    for pattern, kind in (
        (_RANGE_SEC_RE, "seconds"),
        (_SINGLE_SEC_RE, "seconds"),
        (_RANGE_REP_RE, "reps"),
        (_SINGLE_REP_RE, "reps"),
    ):
        match = pattern.match(text)
        if match:
            return (kind, int(match.groups()[-1]))
    return ("other", None)


def apply_deload_to_days(plan_days: list[dict[str, Any]], is_deload: bool) -> list[dict[str, Any]]:
    """Scale working sets by ~0.55 across all exercises on deload weeks without dropping movements."""
    out: list[dict[str, Any]] = []
    for day in plan_days:
        exs = []
        for ex in day.get("exercises", []):
            orig_sets = int(ex.get("sets", 3))
            scaled = max(1, round(orig_sets * 0.55)) if is_deload else orig_sets
            exs.append({**ex, "sets": scaled})
        out.append({**day, "exercises": exs, "is_deload": is_deload})
    return out


def _is_lower_body_exercise(ex: Exercise | None, name: str) -> bool:
    if ex is not None and (set(ex.muscle_groups) & _LOWER_MUSCLES):
        return True
    lowered = name.lower()
    return any(kw in lowered for kw in _LOWER_KEYWORDS)


def _match_exercise_sets(
    rows: list[tuple[WorkoutSet, WorkoutSession]],
    *,
    exercise_id: str | None,
    exercise_name: str,
) -> list[list[WorkoutSet]]:
    name_norm = exercise_name.strip().lower()
    by_session: list[list[WorkoutSet]] = []
    current_sid: str | None = None
    bucket: list[WorkoutSet] = []
    for wset, sess in rows:
        matches_id = bool(exercise_id and wset.exercise_id and wset.exercise_id == exercise_id)
        matches_name = wset.exercise_name.strip().lower() == name_norm
        if not (matches_id or matches_name):
            continue
        if sess.id != current_sid:
            if bucket:
                by_session.append(bucket)
                if len(by_session) >= 2:
                    break
            current_sid = sess.id
            bucket = [wset]
        else:
            bucket.append(wset)
    if bucket and len(by_session) < 2:
        by_session.append(bucket)
    return by_session


def evaluate_double_progression(
    db: Session, user_id: str, planned_exercises: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    """Apply ACSM 2-for-2 rule across last 2 completed sessions per exercise."""
    if not planned_exercises:
        return []
    all_ex = list(db.scalars(select(Exercise)).all())
    by_id = {ex.id: ex for ex in all_ex}
    by_name = {ex.name.lower(): ex for ex in all_ex}
    by_chain: dict[str, list[Exercise]] = defaultdict(list)
    for ex in all_ex:
        if ex.progression_chain:
            by_chain[ex.progression_chain].append(ex)
    for chain_rows in by_chain.values():
        chain_rows.sort(key=lambda item: (item.progression_order, item.name))

    completed_rows = list(
        db.execute(
            select(WorkoutSet, WorkoutSession)
            .join(WorkoutSession, WorkoutSet.session_id == WorkoutSession.id)
            .where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.status == "completed",
                WorkoutSet.completed.is_(True),
            )
            .order_by(
                WorkoutSession.completed_at.desc(),
                WorkoutSession.scheduled_date.desc(),
                WorkoutSession.id.desc(),
                WorkoutSet.set_number.asc(),
            )
        ).all()
    )

    recommendations: list[dict[str, Any]] = []
    for entry in planned_exercises:
        ex_name = str(entry.get("name", "")).strip()
        if not ex_name:
            continue
        ex_id = entry.get("exercise_id")
        ex_obj = by_id.get(ex_id) if isinstance(ex_id, str) else None
        ex_obj = ex_obj or by_name.get(ex_name.lower())
        kind, top_target = parse_rep_target(entry.get("reps") or (ex_obj.suggested_reps if ex_obj else None))
        if top_target is None:
            continue

        recent_two = _match_exercise_sets(
            completed_rows, exercise_id=ex_id if isinstance(ex_id, str) else None, exercise_name=ex_name
        )
        if len(recent_two) < 2:
            continue

        hit_all = all(
            (s.reps >= top_target if kind == "reps" else s.duration_seconds >= top_target)
            for sess_sets in recent_two
            for s in sess_sets
        )
        if not hit_all:
            continue

        max_weight = max((s.weight_kg for s in recent_two[0]), default=0.0)
        if max_weight > 0.0:
            is_lower = _is_lower_body_exercise(ex_obj, ex_name)
            step_kg = 5.0 if is_lower else 2.5
            rec_weight = round(max_weight + step_kg, 1)
            recommendations.append(
                {
                    "exercise_id": ex_obj.id if ex_obj else ex_id,
                    "exercise_name": ex_name,
                    "recommendation_type": "increase_load",
                    "body_region": "lower" if is_lower else "upper",
                    "current_weight_kg": round(max_weight, 1),
                    "increment_kg": step_kg,
                    "recommended_weight_kg": rec_weight,
                    "target_top": top_target,
                    "target_unit": kind,
                    "sessions_evaluated": 2,
                    "reason": f"ACSM 2-for-2 achieved ({top_target}+ {kind} in last 2 sessions); add +{step_kg} kg.",
                    "source_id": "acsm-progression-2009",
                }
            )
            continue

        chain = entry.get("progression_chain") or (ex_obj.progression_chain if ex_obj else None)
        if isinstance(chain, str) and chain in by_chain:
            cur_order = ex_obj.progression_order if ex_obj else 0
            nxt = next((c for c in by_chain[chain] if c.progression_order > cur_order), None)
            if nxt is not None:
                recommendations.append(
                    {
                        "exercise_id": ex_obj.id if ex_obj else ex_id,
                        "exercise_name": ex_name,
                        "recommendation_type": "advance_progression",
                        "progression_chain": chain,
                        "current_progression_order": cur_order,
                        "next_exercise_id": nxt.id,
                        "next_exercise_name": nxt.name,
                        "next_progression_order": nxt.progression_order,
                        "target_top": top_target,
                        "target_unit": kind,
                        "sessions_evaluated": 2,
                        "reason": f"ACSM 2-for-2 achieved ({top_target}+ {kind} in last 2 sessions); advance to {nxt.name}.",
                        "source_id": "acsm-progression-2009",
                    }
                )
    return recommendations
