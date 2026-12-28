"""Social discovery, mutual/goal-based Chaser suggestions, profiles, and showcases."""

from typing import Any

from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.fitness.models import PersonalRecord, WorkoutSession
from app.modules.gamification.models import Achievement, UserAchievement, UserXpBalance
from app.modules.health.models import UserGoal
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.social.models import Follow, Post
from app.modules.social.social_helpers import (
    _get_blocked_ids,
    _get_chasing_ids,
    _get_friend_ids,
    _is_coach_user,
)


def discover_users(db: Session, viewer: User, query: str = "") -> list[dict[str, Any]]:
    """Search active, unblocked VITAL athletes by display name or username."""
    blocked, chasing = _get_blocked_ids(db, viewer.id), _get_chasing_ids(db, viewer.id)
    stmt = (
        select(UserProfile)
        .join(User, UserProfile.user_id == User.id)
        .where(User.is_active.is_(True), User.deleted_at.is_(None), User.id != viewer.id)
    )
    if query.strip():
        q = f"%{query.strip().lower()}%"
        stmt = stmt.where(or_(UserProfile.display_name.ilike(q), UserProfile.username.ilike(q)))
    out: list[dict[str, Any]] = []
    for p in db.scalars(stmt.limit(25)).all():
        if p.user_id in blocked:
            continue
        bal = db.get(UserXpBalance, p.user_id)
        out.append(
            {
                "user_id": p.user_id,
                "display_name": p.display_name,
                "username": p.username,
                "bio": p.bio,
                "level": bal.level if bal else 1,
                "rank_title": bal.title if bal else "Beginner",
                "is_chasing": p.user_id in chasing,
                "is_coach": _is_coach_user(db, p.user_id),
            }
        )
    return out


def suggest_chasers(db: Session, viewer: User, limit: int = 15) -> list[dict[str, Any]]:
    """Suggest chasers ranked by mutual connections and shared primary UserGoal."""
    blocked = _get_blocked_ids(db, viewer.id)
    already_following = set(db.scalars(select(Follow.followee_id).where(Follow.follower_id == viewer.id)).all())
    excluded = blocked | already_following | {viewer.id}
    seed_circle = _get_chasing_ids(db, viewer.id) | _get_friend_ids(db, viewer.id)

    mutual_counts: dict[str, int] = {}
    if seed_circle:
        for uid in db.scalars(
            select(Follow.followee_id).where(Follow.follower_id.in_(seed_circle), Follow.status == "accepted")
        ).all():
            if uid not in excluded:
                mutual_counts[uid] = mutual_counts.get(uid, 0) + 1

    my_goal = db.scalar(select(UserGoal.primary_objective).where(UserGoal.user_id == viewer.id, UserGoal.is_active.is_(True)))
    candidates = db.scalars(
        select(UserProfile)
        .join(User, User.id == UserProfile.user_id)
        .where(User.is_active.is_(True), User.deleted_at.is_(None), User.id != viewer.id)
        .limit(60)
    ).all()
    scored: list[tuple[int, int, dict[str, Any]]] = []
    for p in candidates:
        if p.user_id in excluded or p.username == "vital_team":
            continue
        their_goal = db.scalar(
            select(UserGoal.primary_objective).where(UserGoal.user_id == p.user_id, UserGoal.is_active.is_(True))
        )
        shared_goal = bool(my_goal and their_goal and my_goal == their_goal)
        mutuals = mutual_counts.get(p.user_id, 0)
        bal = db.get(UserXpBalance, p.user_id)
        score = mutuals * 3 + (2 if shared_goal else 0) + (bal.level if bal else 1)
        scored.append(
            (
                score,
                mutuals,
                {
                    "user_id": p.user_id,
                    "display_name": p.display_name,
                    "username": p.username,
                    "bio": p.bio,
                    "level": bal.level if bal else 1,
                    "rank_title": bal.title if bal else "Beginner",
                    "mutual_chasers_count": mutuals,
                    "shared_goal": their_goal if shared_goal else None,
                    "is_coach": _is_coach_user(db, p.user_id),
                },
            )
        )
    scored.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [item[2] for item in scored[:limit]]


def _profile_summary(
    db: Session, viewer: User, target_user_id: str
) -> tuple[UserProfile | None, bool, bool, int, int, str | None]:
    target = db.get(User, target_user_id)
    if not target or not target.is_active or target.deleted_at is not None or target_user_id in _get_blocked_ids(db, viewer.id):
        raise VitalAppError(status_code=404, error_code="profile_not_found", title="Profile Not Found", detail="Profile not found")
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == target_user_id))
    is_priv = bool(db.scalar(select(UserSettings.is_private_account).where(UserSettings.user_id == target_user_id)))
    chasers_count = db.scalar(select(func.count(Follow.id)).where(Follow.followee_id == target_user_id, Follow.status == "accepted")) or 0
    chasing_count = db.scalar(select(func.count(Follow.id)).where(Follow.follower_id == target_user_id, Follow.status == "accepted")) or 0
    follow_status = db.scalar(select(Follow.status).where(Follow.follower_id == viewer.id, Follow.followee_id == target_user_id))
    can_view = (viewer.id == target_user_id) or (not is_priv) or (follow_status == "accepted")
    return prof, is_priv, can_view, int(chasers_count), int(chasing_count), follow_status


def get_social_user_profile(db: Session, viewer: User, target_user_id: str) -> dict[str, Any]:
    """Return social profile respecting private accounts and excluding private weight/calorie metrics."""
    prof, is_priv, can_view, chasers_count, chasing_count, follow_status = _profile_summary(db, viewer, target_user_id)
    xp_bal = db.get(UserXpBalance, target_user_id)
    posts: list[dict[str, Any]] = []
    if can_view:
        for p in db.scalars(
            select(Post).where(Post.user_id == target_user_id, Post.is_hidden.is_(False)).order_by(desc(Post.created_at)).limit(30)
        ).all():
            if p.user_id != viewer.id and p.visibility == "private":
                continue
            posts.append(
                {
                    "id": p.id,
                    "post_type": p.post_type,
                    "caption": p.caption,
                    "visibility": p.visibility,
                    "achievement_card": p.achievement_card,
                    "created_at": p.created_at,
                }
            )
    unlocked = db.execute(
        select(Achievement).join(UserAchievement, Achievement.id == UserAchievement.achievement_id).where(UserAchievement.user_id == target_user_id)
    ).scalars().all()
    prs = db.scalars(select(PersonalRecord).where(PersonalRecord.user_id == target_user_id).order_by(desc(PersonalRecord.achieved_at)).limit(10)).all()
    return {
        "user_id": target_user_id,
        "display_name": prof.display_name if prof else "VITAL Athlete",
        "username": prof.username if prof else None,
        "bio": prof.bio if prof else None,
        "location_city": prof.location_city if prof else None,
        "fitness_interests": prof.fitness_interests if prof else [],
        "profile_theme": prof.profile_theme if prof else "vital_lime",
        "is_private_account": is_priv,
        "chasers_count": chasers_count,
        "chasing_count": chasing_count,
        "is_chasing": follow_status == "accepted",
        "follow_status": follow_status or "none",
        "is_coach": _is_coach_user(db, target_user_id),
        "level": xp_bal.level if xp_bal else 1,
        "rank_title": xp_bal.title if xp_bal else "Beginner",
        "total_xp": xp_bal.total_xp if xp_bal else 0,
        "achievements": [{"code": a.code, "name": a.name, "description": a.description, "category": a.category} for a in unlocked],
        "personal_records": [{"exercise_name": r.exercise_name, "value": r.value, "record_type": r.record_type} for r in prs] if can_view else [],
        "posts": posts,
    }


def get_user_showcase(db: Session, viewer: User, target_user_id: str) -> dict[str, Any]:
    """Return profile showcase with highlights, milestones, PR/workout counts, and privacy notice."""
    base = get_social_user_profile(db, viewer, target_user_id)
    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == target_user_id))
    can_view = (viewer.id == target_user_id) or (not base["is_private_account"]) or base["is_chasing"]
    wo_count = (
        int(db.scalar(select(func.count(WorkoutSession.id)).where(WorkoutSession.user_id == target_user_id, WorkoutSession.status == "completed")) or 0)
        if can_view else 0
    )
    milestones = [p for p in base["posts"] if p["post_type"] in {"milestone", "flex"}] if can_view else []
    handle = base["username"] or target_user_id
    return {
        **base,
        "deep_link": f"vital://social/u/{handle}",
        "is_verified_coach": base["is_coach"],
        "highlights": prof.highlighted_achievements if prof else [],
        "milestone_posts": milestones,
        "stats": {
            "workouts_completed": wo_count,
            "prs_count": len(base["personal_records"]),
            "chasers_count": base["chasers_count"],
            "chasing_count": base["chasing_count"],
        },
        "privacy_notice": "Body weight, waist measurements, and personal nutrition calories are private by default.",
    }
