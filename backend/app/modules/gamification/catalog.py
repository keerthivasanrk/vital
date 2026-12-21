"""Gamification catalog seeding and flexible rhythm streak tracking."""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds
from app.modules.gamification.models import Achievement, Reward, Streak
from app.modules.identity.models import UserProfile


def seed_gamification_catalog(db: Session) -> None:
    """Idempotently seed default achievements and cosmetic rewards."""
    if db.scalar(select(Achievement.id).limit(1)):
        return
    achievements = [
        Achievement(
            code="first_workout",
            category="consistency",
            name="First Workout",
            description="Completed your first scheduled workout.",
            xp_bonus=25,
        ),
        Achievement(
            code="seven_active_days",
            category="consistency",
            name="7-Day Consistency",
            description="Stayed active across 7 days.",
            xp_bonus=50,
        ),
        Achievement(
            code="first_pullup",
            category="strength",
            name="First Pull-Up",
            description="Achieved your first strict pull-up.",
            xp_bonus=50,
        ),
        Achievement(
            code="first_7_meals",
            category="nutrition",
            name="Nutrition Explorer",
            description="Logged meals consistently for 7 days.",
            xp_bonus=40,
        ),
        Achievement(
            code="walking_milestone",
            category="lifestyle",
            name="Daily Walker",
            description="Hit your daily walking step target.",
            xp_bonus=25,
        ),
    ]
    rewards = [
        Reward(
            code="bronze_frame",
            title="Bronze Consistency Frame",
            reward_type="frame",
            required_level=1,
        ),
        Reward(
            code="athlete_badge",
            title="VITAL Athlete Badge",
            reward_type="badge",
            required_level=10,
        ),
        Reward(
            code="partner_gym_pass",
            title="Partner Gym Trial Pass",
            reward_type="voucher",
            required_level=20,
        ),
    ]
    db.add_all(achievements + rewards)
    db.commit()


def update_flexible_streak(db: Session, *, user_id: str, category: str) -> None:
    """Advance flexible rhythm streak with grace-day forgiveness."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    streak = db.scalar(
        select(Streak).where(Streak.user_id == user_id, Streak.category == category)
    )
    if not streak:
        db.add(
            Streak(
                user_id=user_id,
                category=category,
                current_count=1,
                longest_count=1,
                last_active_date=today,
            )
        )
        return

    if streak.last_active_date == today:
        return
    if streak.last_active_date == today - timedelta(days=1):
        streak.current_count += 1
    elif (
        streak.last_active_date == today - timedelta(days=2)
        and streak.recovery_grace_days_remaining > 0
    ):
        streak.recovery_grace_days_remaining -= 1
        streak.current_count += 1
    else:
        streak.current_count = 1
    streak.longest_count = max(streak.longest_count, streak.current_count)
    streak.last_active_date = today
