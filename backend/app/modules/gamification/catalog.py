"""Gamification catalog idempotent upsert seeding and flexible rhythm streak tracking."""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds
from app.modules.gamification.catalog_trophies import COSMETIC_REWARD_CATALOG, TROPHY_CATALOG
from app.modules.gamification.models import Achievement, Reward, Streak
from app.modules.identity.models import UserProfile


def seed_gamification_catalog(db: Session) -> None:
    """Idempotently upsert all trophies and purely cosmetic rewards even on partial DBs."""
    existing_ach = {a.code: a for a in db.scalars(select(Achievement)).all()}
    dirty = False

    for spec in TROPHY_CATALOG:
        row = existing_ach.get(spec.code)
        if row is None:
            db.add(
                Achievement(
                    code=spec.code,
                    category=spec.category,
                    name=spec.name,
                    description=spec.description,
                    xp_bonus=spec.xp_bonus,
                    tier=spec.tier,
                    is_secret=spec.is_secret,
                    icon_key=spec.icon_key,
                    unlock_rule=spec.unlock_rule,
                    target_value=spec.target_value,
                    rarity=spec.rarity,
                )
            )
            dirty = True
        else:
            fields = (
                ("category", spec.category),
                ("name", spec.name),
                ("description", spec.description),
                ("xp_bonus", spec.xp_bonus),
                ("tier", spec.tier),
                ("is_secret", spec.is_secret),
                ("icon_key", spec.icon_key),
                ("unlock_rule", spec.unlock_rule),
                ("target_value", spec.target_value),
                ("rarity", spec.rarity),
            )
            for attr, val in fields:
                if getattr(row, attr) != val:
                    setattr(row, attr, val)
                    dirty = True

    existing_rw = {r.code: r for r in db.scalars(select(Reward)).all()}
    for rw in COSMETIC_REWARD_CATALOG:
        row = existing_rw.get(rw.code)
        if row is None:
            db.add(
                Reward(
                    code=rw.code,
                    title=rw.title,
                    reward_type=rw.reward_type,
                    required_level=rw.required_level,
                    is_competitive_advantage=rw.is_competitive_advantage,
                )
            )
            dirty = True
        else:
            if (
                row.title != rw.title
                or row.reward_type != rw.reward_type
                or row.required_level != rw.required_level
                or row.is_competitive_advantage != rw.is_competitive_advantage
            ):
                row.title = rw.title
                row.reward_type = rw.reward_type
                row.required_level = rw.required_level
                row.is_competitive_advantage = rw.is_competitive_advantage
                dirty = True

    if dirty:
        db.commit()


def update_flexible_streak(db: Session, *, user_id: str, category: str) -> None:
    """Advance flexible rhythm streak with monthly grace-pass refill and zero shame resets."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    today, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    month_key = today.strftime("%Y-%m")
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
                recovery_grace_days_remaining=2,
                weekly_goal_days=5,
                grace_refill_month=month_key,
                last_active_date=today,
            )
        )
        return

    if streak.grace_refill_month != month_key:
        streak.recovery_grace_days_remaining = 2
        streak.grace_refill_month = month_key

    if streak.last_active_date == today:
        streak.paused_at = None
        streak.comeback_message = None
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
    streak.paused_at = None
    streak.comeback_message = None
    streak.longest_count = max(streak.longest_count, streak.current_count)
    streak.last_active_date = today
