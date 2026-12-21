"""Category leaderboards and 7-day accountability challenge creation/joining."""

from datetime import timedelta
from typing import Any, assert_never

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds
from app.core.errors import VitalAppError
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.gamification.models import Challenge, ChallengeMember, Streak, UserXpBalance
from app.modules.gamification.xp_rules import LeaderboardCategory
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.nutrition.models import Meal
from app.modules.verification.models import ActivityEvidence


def _walking_scores_with_tiers(
    db: Session, *, verified_only: bool
) -> tuple[dict[str, int], dict[str, str], dict[str, bool]]:
    sessions = db.scalars(
        select(ActivitySession).where(ActivitySession.activity_type == "walking")
    ).all()
    ev_ids = [s.evidence_id for s in sessions if s.evidence_id]
    ev_map: dict[str, ActivityEvidence] = {}
    if ev_ids:
        for ev in db.scalars(select(ActivityEvidence).where(ActivityEvidence.id.in_(ev_ids))).all():
            ev_map[ev.id] = ev

    totals: dict[str, int] = {}
    best_tier: dict[str, str] = {}
    verified_flag: dict[str, bool] = {}

    for s in sessions:
        ev = ev_map.get(s.evidence_id) if s.evidence_id else None
        is_verified_cam = bool(ev and ev.status == "evidence_accepted" and not ev.is_demo)
        is_demo_cam = bool(ev and ev.is_demo)
        is_sensor = bool(s.sensor_supported)

        if is_verified_cam:
            tier = "camera_verified"
            is_verified = True
        elif is_sensor:
            tier = "sensor_verified"
            is_verified = True
        elif is_demo_cam:
            tier = "demo_capture"
            is_verified = False
        else:
            tier = "self_reported"
            is_verified = False

        if verified_only and not is_verified:
            continue

        totals[s.user_id] = totals.get(s.user_id, 0) + int(s.steps)
        if is_verified:
            verified_flag[s.user_id] = True
            best_tier[s.user_id] = tier
        elif s.user_id not in best_tier:
            verified_flag.setdefault(s.user_id, False)
            best_tier[s.user_id] = tier

    return totals, best_tier, verified_flag


def _category_scores_by_user(
    db: Session, category: LeaderboardCategory, *, verified_only: bool
) -> tuple[dict[str, int], dict[str, str], dict[str, bool]]:
    """Compute per-user integer ranking scores and transparent verification labels."""
    match category:
        case LeaderboardCategory.CONSISTENCY:
            rows = db.execute(
                select(Streak.user_id, func.coalesce(func.sum(Streak.current_count), 0))
                .group_by(Streak.user_id)
            ).all()
            return ({uid: int(total) for uid, total in rows}, {}, {})
        case LeaderboardCategory.WALKING:
            return _walking_scores_with_tiers(db, verified_only=verified_only)
        case LeaderboardCategory.CALISTHENICS:
            rows = db.execute(
                select(WorkoutSession.user_id, func.count(WorkoutSession.id))
                .where(
                    WorkoutSession.training_style == "calisthenics",
                    WorkoutSession.status == "completed",
                )
                .group_by(WorkoutSession.user_id)
            ).all()
            return ({uid: int(cnt) for uid, cnt in rows}, {}, {})
        case LeaderboardCategory.NUTRITION:
            rows = db.execute(
                select(Meal.user_id, func.count(Meal.id)).group_by(Meal.user_id)
            ).all()
            return ({uid: int(cnt) for uid, cnt in rows}, {}, {})
        case unreachable:
            assert_never(unreachable)


def get_category_leaderboard(
    db: Session,
    category: str = "consistency",
    limit: int = 20,
    *,
    verified_only: bool = False,
) -> dict[str, Any]:
    """Rank opted-in users by category metric with transparent verification-tier labeling."""
    try:
        parsed_category = LeaderboardCategory(category)
    except ValueError as exc:
        raise VitalAppError(
            status_code=400,
            error_code="unsupported_leaderboard_category",
            title="Unsupported Category",
            detail=f"Unsupported leaderboard category: {category}",
        ) from exc

    opted_in_rows = db.execute(
        select(UserProfile, UserXpBalance)
        .join(User, User.id == UserProfile.user_id)
        .join(UserSettings, UserSettings.user_id == UserProfile.user_id)
        .outerjoin(UserXpBalance, UserXpBalance.user_id == UserProfile.user_id)
        .where(User.is_active.is_(True), UserSettings.show_on_leaderboards.is_(True))
    ).all()

    category_scores, tiers, verified_map = _category_scores_by_user(
        db, parsed_category, verified_only=verified_only
    )
    scored: list[tuple[int, int, UserProfile, UserXpBalance | None]] = []
    for prof, bal in opted_in_rows:
        total_xp = bal.total_xp if bal else 0
        if parsed_category is LeaderboardCategory.CONSISTENCY:
            score = total_xp + category_scores.get(prof.user_id, 0)
        else:
            score = category_scores.get(prof.user_id, 0)
        if verified_only and parsed_category is LeaderboardCategory.WALKING and score <= 0:
            continue
        scored.append((score, total_xp, prof, bal))

    scored.sort(key=lambda item: (-item[0], -item[1], item[2].display_name.lower()))
    return {
        "category": parsed_category.value,
        "verified_only": verified_only,
        "entries": [
            {
                "rank": idx + 1,
                "user_id": prof.user_id,
                "display_name": prof.display_name,
                "level": bal.level if bal else 1,
                "title": bal.title if bal else "Beginner",
                "score": score,
                "verification_tier": tiers.get(prof.user_id, "logged"),
                "leaderboard_verified": verified_map.get(prof.user_id, False),
            }
            for idx, (score, _, prof, bal) in enumerate(scored[:limit])
        ],
    }


def create_challenge(
    db: Session,
    user: User,
    *,
    title: str,
    category: str,
    challenge_type: str = "friend_battle_7d",
    duration_days: int = 7,
) -> Challenge:
    """Create a challenge anchored to the creator's local IANA date."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    start, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    ch = Challenge(
        creator_user_id=user.id,
        title=title,
        category=category,
        challenge_type=challenge_type,
        start_date=start,
        end_date=start + timedelta(days=duration_days),
        is_active=True,
    )
    db.add(ch)
    db.flush()
    db.add(ChallengeMember(challenge_id=ch.id, user_id=user.id, score=0.0))
    db.commit()
    db.refresh(ch)
    return ch


def join_challenge(db: Session, user: User, challenge_id: str) -> dict[str, Any]:
    """Join an active challenge idempotently."""
    ch = db.get(Challenge, challenge_id)
    if not ch or not ch.is_active:
        raise VitalAppError(
            status_code=404,
            error_code="challenge_not_found",
            title="Challenge Not Found",
            detail="Active challenge not found.",
        )
    existing = db.scalar(
        select(ChallengeMember).where(
            ChallengeMember.challenge_id == challenge_id, ChallengeMember.user_id == user.id
        )
    )
    if not existing:
        db.add(ChallengeMember(challenge_id=challenge_id, user_id=user.id, score=0.0))
        db.commit()
    return {"challenge_id": challenge_id, "joined": True}
