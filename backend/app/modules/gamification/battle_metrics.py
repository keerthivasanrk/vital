"""Category validation, invite codes, and deterministic baseline handicap scoring for Battles."""

import secrets
from datetime import date, timedelta
from enum import StrEnum
from typing import Any, Final, assert_never
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import validate_iana_timezone
from app.core.errors import VitalAppError
from app.modules.fitness.models import ActivitySession, PersonalRecord, WorkoutSession
from app.modules.gamification.battle_tiers import (
    local_date_for,
    measure_consistency_window,
    resolve_battle_verification_tier,
)
from app.modules.gamification.models import Challenge
from app.modules.identity.models import UserProfile


class BattleCategory(StrEnum):
    """Allowed ethical, non-triggering 7-day Battle categories."""

    CONSISTENCY = "consistency"
    STEPS = "steps"
    HYDRATION = "hydration"
    WORKOUTS = "workouts"
    CALISTHENICS = "calisthenics"
    PRS = "prs"


class HandicapMode(StrEnum):
    """Supported Battle scoring modes."""

    IMPROVEMENT = "improvement"
    RAW = "raw"


class BattleVisibility(StrEnum):
    """Supported Battle visibility scopes."""

    PRIVATE = "private"
    FRIENDS = "friends"
    PUBLIC = "public"
    CREW = "crew"


ALLOWED_BATTLE_CATEGORIES: Final[frozenset[str]] = frozenset(c.value for c in BattleCategory)

_CATEGORY_BASELINE_FLOORS: Final[dict[BattleCategory, float]] = {
    BattleCategory.CONSISTENCY: 10.0,
    BattleCategory.STEPS: 1000.0,
    BattleCategory.HYDRATION: 500.0,
    BattleCategory.WORKOUTS: 1.0,
    BattleCategory.CALISTHENICS: 1.0,
    BattleCategory.PRS: 1.0,
}

_WORKOUT_ACTIVITY_TYPES: Final[frozenset[str]] = frozenset(
    {"gym", "home_workout", "calisthenics", "yoga", "running", "cycling"}
)


def parse_battle_category(raw_category: str, *, allow_legacy_walking: bool = False) -> BattleCategory:
    """Parse and enforce allowed Battle categories, rejecting weight/calorie/fasting battles."""
    cleaned = raw_category.strip().lower()
    if allow_legacy_walking and cleaned == "walking":
        return BattleCategory.STEPS
    try:
        return BattleCategory(cleaned)
    except ValueError as exc:
        raise VitalAppError(
            status_code=422,
            error_code="unsupported_battle_category",
            title="Unsupported Battle Category",
            detail=(
                f"Battle category '{raw_category}' is not permitted. Allowed categories: "
                + ", ".join(sorted(ALLOWED_BATTLE_CATEGORIES))
            ),
        ) from exc


def parse_battle_options(visibility: str, handicap_mode: str) -> tuple[BattleVisibility, HandicapMode]:
    """Validate Battle visibility and handicap mode options."""
    try:
        vis = BattleVisibility(visibility.strip().lower())
    except ValueError as exc:
        raise VitalAppError(
            status_code=422,
            error_code="invalid_battle_visibility",
            title="Invalid Visibility",
            detail="Visibility must be private, friends, public, or crew.",
        ) from exc
    try:
        mode = HandicapMode(handicap_mode.strip().lower())
    except ValueError as exc:
        raise VitalAppError(
            status_code=422,
            error_code="invalid_handicap_mode",
            title="Invalid Handicap Mode",
            detail="Handicap mode must be improvement or raw.",
        ) from exc
    return vis, mode


def generate_unique_invite_code(db: Session) -> str:
    """Generate a collision-free Battle invite code."""
    for _ in range(10):
        raw = secrets.token_urlsafe(6).upper().replace("-", "").replace("_", "")[:8]
        code = f"BAT-{raw}"
        if not db.scalar(select(Challenge.id).where(Challenge.invite_code == code)):
            return code
    return f"BAT-{secrets.token_hex(4).upper()}"


def _measure_category_window(
    db: Session, user_id: str, cat: BattleCategory, start_d: date, end_d: date, tz: ZoneInfo
) -> float:
    match cat:
        case BattleCategory.CONSISTENCY:
            return measure_consistency_window(db, user_id, start_d, end_d, tz)
        case BattleCategory.STEPS:
            acts = db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all()
            return float(
                sum(max(0, int(a.steps)) for a in acts if start_d <= local_date_for(a.recorded_at, tz) <= end_d)
            )
        case BattleCategory.HYDRATION:
            acts = db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all()
            return float(
                sum(
                    round(max(0, int(a.hydration_ml)) * float(a.hydration_factor or 1.0))
                    for a in acts
                    if a.hydration_ml > 0 and start_d <= local_date_for(a.recorded_at, tz) <= end_d
                )
            )
        case BattleCategory.WORKOUTS:
            ws_cnt = len(
                db.scalars(
                    select(WorkoutSession.id).where(
                        WorkoutSession.user_id == user_id,
                        WorkoutSession.status == "completed",
                        WorkoutSession.scheduled_date >= start_d,
                        WorkoutSession.scheduled_date <= end_d,
                    )
                ).all()
            )
            act_cnt = sum(
                1
                for a in db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all()
                if a.activity_type in _WORKOUT_ACTIVITY_TYPES
                and a.duration_minutes > 0
                and start_d <= local_date_for(a.recorded_at, tz) <= end_d
            )
            return float(ws_cnt + act_cnt)
        case BattleCategory.CALISTHENICS:
            ws_cnt = len(
                db.scalars(
                    select(WorkoutSession.id).where(
                        WorkoutSession.user_id == user_id,
                        WorkoutSession.training_style == "calisthenics",
                        WorkoutSession.status == "completed",
                        WorkoutSession.scheduled_date >= start_d,
                        WorkoutSession.scheduled_date <= end_d,
                    )
                ).all()
            )
            act_cnt = sum(
                1
                for a in db.scalars(select(ActivitySession).where(ActivitySession.user_id == user_id)).all()
                if a.activity_type == "calisthenics" and start_d <= local_date_for(a.recorded_at, tz) <= end_d
            )
            return float(ws_cnt + act_cnt)
        case BattleCategory.PRS:
            prs = db.scalars(select(PersonalRecord).where(PersonalRecord.user_id == user_id)).all()
            return float(sum(1 for pr in prs if start_d <= local_date_for(pr.achieved_at, tz) <= end_d))
        case unreachable:
            assert_never(unreachable)


def compute_member_battle_metrics(
    db: Session, *, member_user_id: str, challenge: Challenge
) -> dict[str, Any]:
    """Compute baseline handicap score and verification badge for one Battle participant."""
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == member_user_id))
    tz = ZoneInfo(validate_iana_timezone(prof.timezone if prof else "Asia/Kolkata"))
    cat = parse_battle_category(challenge.category, allow_legacy_walking=True)
    duration_days = max(1, (challenge.end_date - challenge.start_date).days)
    lookback_days = max(7, duration_days)
    base_end = challenge.start_date - timedelta(days=1)
    base_start = challenge.start_date - timedelta(days=lookback_days)

    raw_baseline = _measure_category_window(db, member_user_id, cat, base_start, base_end, tz)
    baseline_val = round(raw_baseline * (duration_days / lookback_days), 2)
    current_val = round(
        _measure_category_window(db, member_user_id, cat, challenge.start_date, challenge.end_date, tz), 2
    )
    floor = _CATEGORY_BASELINE_FLOORS[cat]
    denom = max(baseline_val, floor)
    mode = (
        HandicapMode(challenge.handicap_mode)
        if challenge.handicap_mode in {"improvement", "raw"}
        else HandicapMode.IMPROVEMENT
    )

    match mode:
        case HandicapMode.RAW:
            handicap_score = round(current_val, 2)
        case HandicapMode.IMPROVEMENT:
            handicap_score = round((current_val / denom) * 100.0, 2)
        case unreachable:
            assert_never(unreachable)

    tier = resolve_battle_verification_tier(db, member_user_id, challenge.start_date, challenge.end_date, tz)
    return {
        "user_id": member_user_id,
        "display_name": prof.display_name if prof else "VITAL Member",
        "username": prof.username if prof else None,
        "baseline_value": baseline_val,
        "current_value": current_val,
        "improvement_delta": round(current_val - baseline_val, 2),
        "improvement_pct": round(((current_val - baseline_val) / denom) * 100.0, 2),
        "handicap_score": handicap_score,
        "score": handicap_score,
        "verification_tier": tier,
    }
