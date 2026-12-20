"""Service layer for server-derived XP ledger, levels, streaks, achievements, leaderboards, and battles."""

from datetime import timedelta
from enum import StrEnum
from typing import assert_never

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds, utcnow
from app.core.outbox import emit_event
from app.modules.fitness.models import ActivitySession, WorkoutSession
from app.modules.gamification.models import (
    Achievement,
    Challenge,
    ChallengeMember,
    Reward,
    Streak,
    UserAchievement,
    UserXpBalance,
    XpLedger,
)
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.nutrition.models import Meal


class LeaderboardCategory(StrEnum):
    CONSISTENCY = "consistency"
    WALKING = "walking"
    CALISTHENICS = "calisthenics"
    NUTRITION = "nutrition"

XP_ACTIVITY_VALUES: dict[str, int] = {
    "complete_workout": 50,
    "movement_goal": 25,
    "hydration_target": 15,
    "meal_logging": 20,
    "weekly_challenge": 100,
    "weekly_consistency": 150,
    "personal_milestone": 75,
}

LEVEL_TITLES: list[tuple[int, str]] = [
    (50, "Champion"),
    (40, "Elite"),
    (30, "Athlete"),
    (20, "Disciplined"),
    (10, "Consistent"),
    (5, "Active"),
    (1, "Beginner"),
]


def compute_level_and_title(total_xp: int) -> tuple[int, str]:
    level = max(1, (total_xp // 150) + 1)
    title = "Beginner"
    for min_lvl, label in LEVEL_TITLES:
        if level >= min_lvl:
            title = label
            break
    return level, title


def seed_gamification_catalog(db: Session) -> None:
    if db.scalar(select(Achievement.id).limit(1)):
        return
    achievements = [
        Achievement(code="first_workout", category="consistency", name="First Workout", description="Completed your first scheduled workout.", xp_bonus=25),
        Achievement(code="seven_active_days", category="consistency", name="7-Day Consistency", description="Stayed active across 7 days.", xp_bonus=50),
        Achievement(code="first_pullup", category="strength", name="First Pull-Up", description="Achieved your first strict pull-up.", xp_bonus=50),
        Achievement(code="first_7_meals", category="nutrition", name="Nutrition Explorer", description="Logged meals consistently for 7 days.", xp_bonus=40),
        Achievement(code="walking_milestone", category="lifestyle", name="Daily Walker", description="Hit your daily walking step target.", xp_bonus=25),
    ]
    rewards = [
        Reward(code="bronze_frame", title="Bronze Consistency Frame", reward_type="frame", required_level=1),
        Reward(code="athlete_badge", title="VITAL Athlete Badge", reward_type="badge", required_level=10),
        Reward(code="partner_gym_pass", title="Partner Gym Trial Pass", reward_type="voucher", required_level=20),
    ]
    db.add_all(achievements + rewards)
    db.commit()


def award_xp_server_side(
    db: Session,
    *,
    user_id: str,
    activity_code: str,
    source_event_key: str,
    evidence_id: str | None = None,
) -> dict:
    """
    Append an immutable XP entry. Never allows duplicate XP for the same source_event_key.
    """
    seed_gamification_catalog(db)
    xp_amount = XP_ACTIVITY_VALUES.get(activity_code)
    if xp_amount is None:
        raise HTTPException(status_code=400, detail=f"Unsupported XP activity_code: {activity_code}")

    existing = db.scalar(
        select(XpLedger).where(
            XpLedger.user_id == user_id, XpLedger.source_event_key == source_event_key
        )
    )
    if not existing and evidence_id:
        existing = db.scalar(
            select(XpLedger).where(
                XpLedger.user_id == user_id, XpLedger.evidence_id == evidence_id
            )
        )
    balance = db.get(UserXpBalance, user_id)
    if not balance:
        balance = UserXpBalance(user_id=user_id, total_xp=0, level=1, title="Beginner")
        db.add(balance)
        db.flush()

    if existing:
        return {
            "awarded": False,
            "reason": "duplicate_source_event_key",
            "total_xp": balance.total_xp,
            "level": balance.level,
            "title": balance.title,
        }

    ledger_row = XpLedger(
        user_id=user_id,
        activity_code=activity_code,
        source_event_key=source_event_key,
        xp_amount=xp_amount,
        evidence_id=evidence_id,
    )
    db.add(ledger_row)
    db.flush()

    balance.total_xp += xp_amount
    new_lvl, new_title = compute_level_and_title(balance.total_xp)
    balance.level = new_lvl
    balance.title = new_title

    # Update active 7-day challenge scores if participating
    active_memberships = db.scalars(
        select(ChallengeMember)
        .join(Challenge, ChallengeMember.challenge_id == Challenge.id)
        .where(ChallengeMember.user_id == user_id, Challenge.is_active.is_(True))
    ).all()
    for mem in active_memberships:
        mem.score += xp_amount

    # Flexible streak update
    streak_cat = (
        "workout"
        if activity_code == "complete_workout"
        else "meal_logging"
        if activity_code == "meal_logging"
        else "hydration" if activity_code == "hydration_target" else "movement"
    )
    _update_flexible_streak(db, user_id=user_id, category=streak_cat)

    # Unlock first_workout achievement if applicable
    if activity_code == "complete_workout":
        ach = db.scalar(select(Achievement).where(Achievement.code == "first_workout"))
        if ach:
            already = db.scalar(
                select(UserAchievement).where(
                    UserAchievement.user_id == user_id, UserAchievement.achievement_id == ach.id
                )
            )
            if not already:
                db.add(UserAchievement(user_id=user_id, achievement_id=ach.id))
                emit_event(
                    db,
                    event_type="ACHIEVEMENT_UNLOCKED",
                    aggregate_type="achievement",
                    aggregate_id=ach.id,
                    payload={"user_id": user_id, "code": ach.code},
                )

    emit_event(
        db,
        event_type="XP_AWARDED",
        aggregate_type="xp_ledger",
        aggregate_id=ledger_row.id,
        payload={
            "user_id": user_id,
            "activity_code": activity_code,
            "xp_amount": xp_amount,
            "total_xp": balance.total_xp,
            "level": balance.level,
        },
    )
    db.commit()
    return {
        "awarded": True,
        "xp_amount": xp_amount,
        "total_xp": balance.total_xp,
        "level": balance.level,
        "title": balance.title,
    }


def _update_flexible_streak(db: Session, *, user_id: str, category: str) -> None:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    streak = db.scalar(
        select(Streak).where(Streak.user_id == user_id, Streak.category == category)
    )
    if not streak:
        streak = Streak(
            user_id=user_id,
            category=category,
            current_count=1,
            longest_count=1,
            last_active_date=today,
        )
        db.add(streak)
        return

    if streak.last_active_date == today:
        return
    if streak.last_active_date == today - timedelta(days=1):
        streak.current_count += 1
    elif (
        streak.last_active_date == today - timedelta(days=2)
        and streak.recovery_grace_days_remaining > 0
    ):
        # Flexible forgiveness: 1 missed day treated as recovery day without destroying streak
        streak.recovery_grace_days_remaining -= 1
        streak.current_count += 1
    else:
        streak.current_count = 1
    streak.longest_count = max(streak.longest_count, streak.current_count)
    streak.last_active_date = today


def get_gamification_profile(db: Session, user: User) -> dict:
    seed_gamification_catalog(db)
    bal = db.get(UserXpBalance, user.id)
    streaks = db.scalars(select(Streak).where(Streak.user_id == user.id)).all()
    unlocked = db.scalars(
        select(UserAchievement).where(UserAchievement.user_id == user.id)
    ).all()
    return {
        "total_xp": bal.total_xp if bal else 0,
        "level": bal.level if bal else 1,
        "title": bal.title if bal else "Beginner",
        "streaks": [
            {
                "category": s.category,
                "current_count": s.current_count,
                "longest_count": s.longest_count,
                "recovery_grace_days_remaining": s.recovery_grace_days_remaining,
            }
            for s in streaks
        ],
        "achievements_unlocked": len(unlocked),
    }


def _category_scores_by_user(db: Session, category: LeaderboardCategory) -> dict[str, int]:
    """Compute per-user integer ranking scores for the selected leaderboard category."""
    match category:
        case LeaderboardCategory.CONSISTENCY:
            rows = db.execute(
                select(Streak.user_id, func.coalesce(func.sum(Streak.current_count), 0))
                .group_by(Streak.user_id)
            ).all()
            return {uid: int(total) for uid, total in rows}
        case LeaderboardCategory.WALKING:
            rows = db.execute(
                select(ActivitySession.user_id, func.coalesce(func.sum(ActivitySession.steps), 0))
                .group_by(ActivitySession.user_id)
            ).all()
            return {uid: int(total) for uid, total in rows}
        case LeaderboardCategory.CALISTHENICS:
            rows = db.execute(
                select(WorkoutSession.user_id, func.count(WorkoutSession.id))
                .where(
                    WorkoutSession.training_style == "calisthenics",
                    WorkoutSession.status == "completed",
                )
                .group_by(WorkoutSession.user_id)
            ).all()
            return {uid: int(cnt) for uid, cnt in rows}
        case LeaderboardCategory.NUTRITION:
            rows = db.execute(
                select(Meal.user_id, func.count(Meal.id)).group_by(Meal.user_id)
            ).all()
            return {uid: int(cnt) for uid, cnt in rows}
        case unreachable:
            assert_never(unreachable)


def get_category_leaderboard(db: Session, category: str = "consistency", limit: int = 20) -> dict:
    try:
        parsed_category = LeaderboardCategory(category)
    except ValueError as exc:
        raise HTTPException(
            status_code=400, detail=f"Unsupported leaderboard category: {category}"
        ) from exc

    opted_in_rows = db.execute(
        select(UserProfile, UserXpBalance)
        .join(User, User.id == UserProfile.user_id)
        .join(UserSettings, UserSettings.user_id == UserProfile.user_id)
        .outerjoin(UserXpBalance, UserXpBalance.user_id == UserProfile.user_id)
        .where(User.is_active.is_(True), UserSettings.show_on_leaderboards.is_(True))
    ).all()

    category_scores = _category_scores_by_user(db, parsed_category)
    scored: list[tuple[int, int, UserProfile, UserXpBalance | None]] = []
    for prof, bal in opted_in_rows:
        total_xp = bal.total_xp if bal else 0
        if parsed_category is LeaderboardCategory.CONSISTENCY:
            score = total_xp + category_scores.get(prof.user_id, 0)
        else:
            score = category_scores.get(prof.user_id, 0)
        scored.append((score, total_xp, prof, bal))

    scored.sort(key=lambda item: (-item[0], -item[1], item[2].display_name.lower()))
    return {
        "category": parsed_category.value,
        "entries": [
            {
                "rank": idx + 1,
                "user_id": prof.user_id,
                "display_name": prof.display_name,
                "level": bal.level if bal else 1,
                "title": bal.title if bal else "Beginner",
                "score": score,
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
    start = utcnow().date()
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


def join_challenge(db: Session, user: User, challenge_id: str) -> dict:
    ch = db.get(Challenge, challenge_id)
    if not ch or not ch.is_active:
        raise HTTPException(status_code=404, detail="Active challenge not found")
    existing = db.scalar(
        select(ChallengeMember).where(
            ChallengeMember.challenge_id == challenge_id, ChallengeMember.user_id == user.id
        )
    )
    if not existing:
        db.add(ChallengeMember(challenge_id=challenge_id, user_id=user.id, score=0.0))
        db.commit()
    return {"challenge_id": challenge_id, "joined": True}
