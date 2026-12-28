"""Phase 7 Gamification v2 and Adaptive Notification sections for DPDP portable data export."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.modules.gamification.models import (
    Achievement,
    Reward,
    Streak,
    UserAchievement,
    UserXpBalance,
)
from app.modules.gamification.models_v2 import (
    DailyDropClaim,
    FlexCardExport,
    LeagueStanding,
    Season,
    UserReward,
)
from app.modules.platform.models import (
    Notification,
    NotificationDeliveryLog,
    NotificationPreference,
)


def _serialize_notification_pref(pref: NotificationPreference | None) -> dict[str, Any] | None:
    if pref is None:
        return None
    return {
        "workout_reminders": pref.workout_reminders,
        "meal_reminders": pref.meal_reminders,
        "hydration_reminders": pref.hydration_reminders,
        "social_notifications": pref.social_notifications,
        "recovery_reminders": pref.recovery_reminders,
        "weekly_weighin_reminders": pref.weekly_weighin_reminders,
        "checkin_reminders": pref.checkin_reminders,
        "battle_notifications": pref.battle_notifications,
        "coach_notifications": pref.coach_notifications,
        "daily_drop_notifications": pref.daily_drop_notifications,
        "push_enabled": pref.push_enabled,
        "daily_cap": pref.daily_cap,
        "preferred_tone": pref.preferred_tone,
        "smart_suppression_enabled": pref.smart_suppression_enabled,
        "ignored_categories": pref.ignored_categories,
        "prime_prompt_shown": pref.prime_prompt_shown,
        "quiet_hours_start": pref.quiet_hours_start,
        "quiet_hours_end": pref.quiet_hours_end,
    }


def build_gamification_and_notifications_export_sections(
    db: Session, user_id: str
) -> dict[str, Any]:
    """Serialize Phase 7 gamification, reward, league, drop, flex card, and notification rows."""
    bal = db.get(UserXpBalance, user_id)
    streaks = db.scalars(select(Streak).where(Streak.user_id == user_id)).all()
    achievements = db.execute(
        select(UserAchievement, Achievement)
        .join(Achievement, Achievement.id == UserAchievement.achievement_id)
        .where(UserAchievement.user_id == user_id)
    ).all()
    rewards = db.execute(
        select(UserReward, Reward)
        .join(Reward, Reward.id == UserReward.reward_id)
        .where(UserReward.user_id == user_id)
    ).all()
    standings = db.execute(
        select(LeagueStanding, Season)
        .join(Season, Season.id == LeagueStanding.season_id)
        .where(LeagueStanding.user_id == user_id)
    ).all()
    drops = db.scalars(
        select(DailyDropClaim).where(DailyDropClaim.user_id == user_id)
    ).all()
    flex_cards = db.scalars(
        select(FlexCardExport).where(FlexCardExport.user_id == user_id)
    ).all()
    notifications = db.scalars(
        select(Notification).where(Notification.user_id == user_id)
    ).all()
    pref = db.get(NotificationPreference, user_id)
    delivery_logs = db.scalars(
        select(NotificationDeliveryLog).where(NotificationDeliveryLog.user_id == user_id)
    ).all()

    return {
        "gamification_balance": (
            {
                "total_xp": bal.total_xp,
                "level": bal.level,
                "title": bal.title,
                "updated_at": format_utc_iso(bal.updated_at),
            }
            if bal
            else None
        ),
        "streaks": [
            {
                "id": s.id,
                "category": s.category,
                "current_count": s.current_count,
                "longest_count": s.longest_count,
                "recovery_grace_days_remaining": s.recovery_grace_days_remaining,
                "weekly_goal_days": s.weekly_goal_days,
                "grace_refill_month": s.grace_refill_month,
                "planned_recovery_days": s.planned_recovery_days,
                "last_active_date": str(s.last_active_date) if s.last_active_date else None,
                "paused_at": format_utc_iso(s.paused_at),
                "comeback_message": s.comeback_message,
            }
            for s in streaks
        ],
        "user_achievements": [
            {
                "id": ua.id,
                "achievement_id": a.id,
                "code": a.code,
                "name": a.name,
                "tier": a.tier,
                "progress_value": ua.progress_value,
                "xp_awarded": ua.xp_awarded,
                "unlocked_at": format_utc_iso(ua.unlocked_at),
            }
            for ua, a in achievements
        ],
        "user_rewards": [
            {
                "id": ur.id,
                "reward_id": rw.id,
                "code": rw.code,
                "title": rw.title,
                "reward_type": rw.reward_type,
                "equipped_slot": ur.equipped_slot,
                "is_equipped": ur.is_equipped,
                "unlocked_at": format_utc_iso(ur.unlocked_at),
            }
            for ur, rw in rewards
        ],
        "league_standings": [
            {
                "id": ls.id,
                "season_id": sea.id,
                "season_code": sea.code,
                "week_key": ls.week_key,
                "division": ls.division,
                "weekly_xp": ls.weekly_xp,
                "healthy_days": ls.healthy_days,
                "rank_position": ls.rank_position,
                "promoted": ls.promoted,
                "updated_at": format_utc_iso(ls.updated_at),
            }
            for ls, sea in standings
        ],
        "daily_drop_claims": [
            {
                "id": dc.id,
                "local_date": str(dc.local_date),
                "drop_kind": dc.drop_kind,
                "reward_code": dc.reward_code,
                "xp_awarded": dc.xp_awarded,
                "created_at": format_utc_iso(dc.created_at),
            }
            for dc in drops
        ],
        "flex_card_exports": [
            {
                "id": fc.id,
                "template_key": fc.template_key,
                "card_kind": fc.card_kind,
                "title": fc.title,
                "metric_summary": fc.metric_summary,
                "hide_body_weight": fc.hide_body_weight,
                "verification_tier": fc.verification_tier,
                "created_at": format_utc_iso(fc.created_at),
            }
            for fc in flex_cards
        ],
        "notifications": [
            {
                "id": n.id,
                "category": n.category,
                "title": n.title,
                "body": n.body,
                "is_read": n.is_read,
                "deep_link": n.deep_link,
                "action_buttons": n.action_buttons,
                "delivery_channel": n.delivery_channel,
                "push_status": n.push_status,
                "tone": n.tone,
                "delivered_at": format_utc_iso(n.delivered_at),
                "dismissed_at": format_utc_iso(n.dismissed_at),
            }
            for n in notifications
        ],
        "notification_preferences": _serialize_notification_pref(pref),
        "notification_delivery_logs": [
            {
                "id": dl.id,
                "notification_id": dl.notification_id,
                "category": dl.category,
                "channel": dl.channel,
                "status": dl.status,
                "suppressed_reason": dl.suppressed_reason,
                "tone": dl.tone,
                "created_at": format_utc_iso(dl.created_at),
            }
            for dl in delivery_logs
        ],
    }
