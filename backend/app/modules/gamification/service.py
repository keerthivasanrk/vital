"""Gamification service facade for XP, streaks, profiles, leaderboards, and challenges."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.gamification.leaderboards import (
    create_challenge,
    get_category_leaderboard,
    join_challenge,
)
from app.modules.gamification.models import Streak, UserAchievement, UserXpBalance
from app.modules.gamification.xp_ledger import (
    award_t0_self_report_xp,
    award_xp_server_side,
    seed_gamification_catalog,
)
from app.modules.gamification.xp_rules import (
    DAILY_XP_CAPS_BY_CODE,
    T0_SELF_REPORT_XP_VALUES,
    XP_ACTIVITY_VALUES,
    LeaderboardCategory,
    compute_level_and_title,
)
from app.modules.identity.models import User

__all__ = [
    "LeaderboardCategory",
    "XP_ACTIVITY_VALUES",
    "award_t0_self_report_xp",
    "award_xp_server_side",
    "compute_level_and_title",
    "create_challenge",
    "get_category_leaderboard",
    "get_gamification_profile",
    "join_challenge",
    "seed_gamification_catalog",
]


def get_gamification_profile(db: Session, user: User) -> dict[str, Any]:
    """Return user's XP balance, flexible streaks, and unlocked achievements count."""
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
        "xp_rules": {
            "t0_self_report": T0_SELF_REPORT_XP_VALUES,
            "verified_tiers": XP_ACTIVITY_VALUES,
            "daily_caps": DAILY_XP_CAPS_BY_CODE,
        },
    }
