"""Gamification service facade for XP, trophies, rhythm, rewards, drops, leagues, flex, and battles."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.gamification.battles_service import (
    create_battle,
    finalize_challenge,
    get_battle_standings,
    join_challenge_by_id_or_code,
    list_challenge_invites,
    list_visible_challenges,
    respond_challenge_invite,
)
from app.modules.gamification.daily_drop_service import claim_daily_drop, get_daily_drop_status
from app.modules.gamification.flex_card_service import create_flex_card, list_flex_cards
from app.modules.gamification.leaderboards import (
    create_challenge,
    get_category_leaderboard,
    join_challenge,
)
from app.modules.gamification.leagues_service import ensure_active_season, get_league_overview
from app.modules.gamification.models import Streak, UserAchievement, UserXpBalance
from app.modules.gamification.rewards_service import equip_cosmetic_reward, list_rewards
from app.modules.gamification.rhythm_service import (
    get_rhythm_summary,
    update_rhythm_goal,
    use_recovery_pass,
)
from app.modules.gamification.trophy_evaluator import (
    award_milestone_bonus_xp,
    evaluate_user_trophies,
    list_user_trophies,
)
from app.modules.gamification.widget_snapshot import get_widget_snapshot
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
    "award_milestone_bonus_xp",
    "award_t0_self_report_xp",
    "award_xp_server_side",
    "claim_daily_drop",
    "compute_level_and_title",
    "create_battle",
    "create_challenge",
    "create_flex_card",
    "ensure_active_season",
    "equip_cosmetic_reward",
    "evaluate_user_trophies",
    "finalize_challenge",
    "get_battle_standings",
    "get_category_leaderboard",
    "get_daily_drop_status",
    "get_gamification_profile",
    "get_league_overview",
    "get_rhythm_summary",
    "get_widget_snapshot",
    "join_challenge",
    "join_challenge_by_id_or_code",
    "list_challenge_invites",
    "list_flex_cards",
    "list_rewards",
    "list_user_trophies",
    "list_visible_challenges",
    "respond_challenge_invite",
    "seed_gamification_catalog",
    "update_rhythm_goal",
    "use_recovery_pass",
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
