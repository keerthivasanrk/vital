"""Category leaderboards with global/friends/city scopes and transparent verification tiers."""

from enum import StrEnum
from typing import Any, assert_never

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.fitness.models_recovery import WearableSyncEvent
from app.modules.gamification.battle_tiers import is_pose_evidence, pick_higher_tier
from app.modules.gamification.battles_service import create_battle, join_challenge_by_id_or_code
from app.modules.gamification.models import Challenge, Streak, UserXpBalance
from app.modules.gamification.xp_rules import LeaderboardCategory
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.nutrition.models import Meal
from app.modules.social.social_helpers import _get_blocked_ids, _get_friend_ids
from app.modules.verification.models import ActivityEvidence


class LeaderboardScope(StrEnum):
    """Supported category-fair leaderboard audience scopes."""

    GLOBAL = "global"
    FRIENDS = "friends"
    CITY = "city"


def _ev_tier_map(db: Session, ev_ids: list[str]) -> dict[str, ActivityEvidence]:
    if not ev_ids:
        return {}
    return {
        ev.id: ev
        for ev in db.scalars(select(ActivityEvidence).where(ActivityEvidence.id.in_(ev_ids))).all()
    }


def _walking_scores_with_tiers(
    db: Session, *, verified_only: bool
) -> tuple[dict[str, int], dict[str, str], dict[str, bool]]:
    sessions = db.scalars(select(ActivitySession).where(ActivitySession.activity_type == "walking")).all()
    ev_map = _ev_tier_map(db, [s.evidence_id for s in sessions if s.evidence_id])
    totals: dict[str, int] = {}
    best_tier: dict[str, str] = {}
    verified_flag: dict[str, bool] = {}

    for s in sessions:
        ev = ev_map.get(s.evidence_id) if s.evidence_id else None
        is_cam = bool(ev and ev.status == "evidence_accepted" and not ev.is_demo)
        is_pose = bool((is_cam and ev is not None and is_pose_evidence(ev)) or (s.gps_summary or {}).get("pose_verified"))
        if is_pose:
            tier, is_ver = "pose_verified", True
        elif is_cam:
            tier, is_ver = "camera_verified", True
        elif s.sensor_supported:
            tier, is_ver = "sensor_verified", True
        else:
            tier, is_ver = "logged", False
        if verified_only and not is_ver:
            continue
        totals[s.user_id] = totals.get(s.user_id, 0) + int(s.steps)
        if is_ver:
            verified_flag[s.user_id] = True
            best_tier[s.user_id] = pick_higher_tier(best_tier.get(s.user_id), tier)
        elif s.user_id not in best_tier:
            verified_flag.setdefault(s.user_id, False)
            best_tier[s.user_id] = tier
    return totals, best_tier, verified_flag


def _evidence_tiers_by_user(
    db: Session, *, activity_types: set[str] | None = None, include_sensor_logs: bool = False
) -> tuple[dict[str, str], dict[str, bool]]:
    stmt = select(ActivityEvidence).where(ActivityEvidence.status == "evidence_accepted")
    if activity_types:
        stmt = stmt.where(ActivityEvidence.activity_type.in_(activity_types))
    tiers: dict[str, str] = {}
    verified: dict[str, bool] = {}
    for ev in db.scalars(stmt).all():
        if ev.is_demo:
            tiers.setdefault(ev.user_id, "logged")
            verified.setdefault(ev.user_id, False)
            continue
        tier = "pose_verified" if is_pose_evidence(ev) else "camera_verified"
        tiers[ev.user_id] = pick_higher_tier(tiers.get(ev.user_id), tier)
        verified[ev.user_id] = True
    if include_sensor_logs:
        act_stmt = select(ActivitySession)
        if activity_types:
            act_stmt = act_stmt.where(ActivitySession.activity_type.in_(activity_types))
        for act in db.scalars(act_stmt).all():
            if (act.gps_summary or {}).get("pose_verified"):
                tiers[act.user_id] = pick_higher_tier(tiers.get(act.user_id), "pose_verified")
                verified[act.user_id] = True
            elif act.sensor_supported:
                tiers[act.user_id] = pick_higher_tier(tiers.get(act.user_id), "sensor_verified")
                verified[act.user_id] = True
        if activity_types is None:
            for uid in db.scalars(select(WearableSyncEvent.user_id).distinct()).all():
                tiers[uid] = pick_higher_tier(tiers.get(uid), "sensor_verified")
                verified[uid] = True
    return tiers, verified


def _category_scores_by_user(
    db: Session, category: LeaderboardCategory, *, verified_only: bool
) -> tuple[dict[str, int], dict[str, str], dict[str, bool]]:
    match category:
        case LeaderboardCategory.CONSISTENCY:
            rows = db.execute(select(Streak.user_id, func.coalesce(func.sum(Streak.current_count), 0)).group_by(Streak.user_id)).all()
            tiers, ver = _evidence_tiers_by_user(db, include_sensor_logs=True)
            return ({uid: int(total) for uid, total in rows}, tiers, ver)
        case LeaderboardCategory.WALKING:
            return _walking_scores_with_tiers(db, verified_only=verified_only)
        case LeaderboardCategory.CALISTHENICS:
            rows = db.execute(
                select(WorkoutSession.user_id, func.count(WorkoutSession.id))
                .where(WorkoutSession.training_style == "calisthenics", WorkoutSession.status == "completed")
                .group_by(WorkoutSession.user_id)
            ).all()
            tiers, ver = _evidence_tiers_by_user(db, activity_types={"calisthenics"}, include_sensor_logs=True)
            return ({uid: int(cnt) for uid, cnt in rows}, tiers, ver)
        case LeaderboardCategory.NUTRITION:
            rows = db.execute(select(Meal.user_id, func.count(Meal.id)).group_by(Meal.user_id)).all()
            meal_types = {"eating_breakfast", "eating_lunch", "eating_snack", "eating_dinner", "eating_other"}
            tiers, ver = _evidence_tiers_by_user(db, activity_types=meal_types)
            return ({uid: int(cnt) for uid, cnt in rows}, tiers, ver)
        case unreachable:
            assert_never(unreachable)


def get_category_leaderboard(
    db: Session,
    category: str = "consistency",
    limit: int = 20,
    *,
    verified_only: bool = False,
    scope: str = "global",
    viewer: User | None = None,
) -> dict[str, Any]:
    """Rank opted-in users by category and scope with transparent verification-tier metadata."""
    try:
        parsed_category = LeaderboardCategory(category)
    except ValueError as exc:
        raise VitalAppError(status_code=400, error_code="unsupported_leaderboard_category", title="Unsupported Category", detail=f"Unsupported leaderboard category: {category}") from exc
    try:
        parsed_scope = LeaderboardScope(scope.strip().lower())
    except ValueError as exc:
        raise VitalAppError(status_code=400, error_code="unsupported_leaderboard_scope", title="Unsupported Scope", detail=f"Unsupported leaderboard scope: {scope}") from exc

    stmt = (
        select(UserProfile, UserXpBalance)
        .join(User, User.id == UserProfile.user_id)
        .join(UserSettings, UserSettings.user_id == UserProfile.user_id)
        .outerjoin(UserXpBalance, UserXpBalance.user_id == UserProfile.user_id)
        .where(User.is_active.is_(True), UserSettings.show_on_leaderboards.is_(True))
    )
    blocked = _get_blocked_ids(db, viewer.id) if viewer is not None else set()
    viewer_city: str | None = None

    match parsed_scope:
        case LeaderboardScope.GLOBAL:
            pass
        case LeaderboardScope.FRIENDS:
            if viewer is None:
                raise VitalAppError(status_code=401, error_code="auth_required", title="Authentication Required", detail="Sign in to view friends leaderboard.")
            allowed = (_get_friend_ids(db, viewer.id) | {viewer.id}) - blocked
            stmt = stmt.where(UserProfile.user_id.in_(allowed))
        case LeaderboardScope.CITY:
            if viewer is None:
                raise VitalAppError(status_code=401, error_code="auth_required", title="Authentication Required", detail="Sign in to view city leaderboard.")
            v_prof = db.scalar(select(UserProfile).where(UserProfile.user_id == viewer.id))
            viewer_city = v_prof.location_city.strip() if v_prof and v_prof.location_city and v_prof.location_city.strip() else None
            if viewer_city is None:
                return {"category": parsed_category.value, "scope": parsed_scope.value, "city": None, "verified_only": verified_only, "entries": []}
            stmt = stmt.where(func.lower(func.trim(UserProfile.location_city)) == viewer_city.lower())
        case unreachable:
            assert_never(unreachable)

    opted_in_rows = db.execute(stmt).all()
    category_scores, tiers, verified_map = _category_scores_by_user(db, parsed_category, verified_only=verified_only)
    scored: list[tuple[int, int, UserProfile, UserXpBalance | None]] = []
    for prof, bal in opted_in_rows:
        if prof.user_id in blocked:
            continue
        total_xp = bal.total_xp if bal else 0
        score = total_xp + category_scores.get(prof.user_id, 0) if parsed_category is LeaderboardCategory.CONSISTENCY else category_scores.get(prof.user_id, 0)
        if verified_only and (
            (parsed_category is LeaderboardCategory.WALKING and score <= 0)
            or (parsed_category is not LeaderboardCategory.WALKING and not verified_map.get(prof.user_id, False))
        ):
            continue
        scored.append((score, total_xp, prof, bal))

    scored.sort(key=lambda item: (-item[0], -item[1], item[2].display_name.lower()))
    out: dict[str, Any] = {
        "category": parsed_category.value, "scope": parsed_scope.value, "verified_only": verified_only,
        "entries": [
            {
                "rank": idx + 1, "user_id": prof.user_id, "display_name": prof.display_name,
                "level": bal.level if bal else 1, "title": bal.title if bal else "Beginner",
                "score": score, "verification_tier": tiers.get(prof.user_id, "logged"),
                "leaderboard_verified": verified_map.get(prof.user_id, False),
            }
            for idx, (score, _, prof, bal) in enumerate(scored[:limit])
        ],
    }
    if parsed_scope is LeaderboardScope.CITY:
        out["city"] = viewer_city
    return out


def create_challenge(
    db: Session, user: User, *, title: str, category: str, challenge_type: str = "friend_battle_7d", duration_days: int = 7,
) -> Challenge:
    """Create a challenge anchored to the creator's local IANA date."""
    return create_battle(
        db,
        user,
        title=title,
        category=category,
        challenge_type=challenge_type,
        duration_days=duration_days,
        allow_legacy_walking=True,
    )


def join_challenge(db: Session, user: User, challenge_id: str) -> dict[str, Any]:
    """Join an active challenge idempotently."""
    return join_challenge_by_id_or_code(db, user, challenge_id=challenge_id)
