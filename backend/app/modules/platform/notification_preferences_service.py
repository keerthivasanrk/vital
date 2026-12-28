"""Notification preference defaults, read-state updates, and device token registration."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.modules.identity.models import User, UserDevice, UserPreference
from app.modules.platform.models import Notification, NotificationPreference
from app.modules.platform.notification_templates import normalize_tone


def serialize_notification(notif: Notification) -> dict[str, Any]:
    """Serialize a Notification row including Phase 7 metadata."""
    return {
        "id": notif.id,
        "category": notif.category,
        "title": notif.title,
        "body": notif.body,
        "is_read": notif.is_read,
        "deep_link": notif.deep_link,
        "action_buttons": notif.action_buttons,
        "delivery_channel": notif.delivery_channel,
        "push_status": notif.push_status,
        "tone": notif.tone,
        "delivered_at": format_utc_iso(notif.delivered_at),
        "dismissed_at": format_utc_iso(notif.dismissed_at),
    }


def get_or_create_notification_prefs(db: Session, user_id: str) -> NotificationPreference:
    """Load or create NotificationPreference seeded from onboarding UserPreference defaults."""
    pref = db.get(NotificationPreference, user_id)
    if pref is not None:
        return pref
    user_pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user_id))
    hard_limit = max(1, get_settings().notifications_daily_cap_hard_limit)
    initial_cap = min(max(1, user_pref.daily_reminder_cap if user_pref else 4), hard_limit)
    pref = NotificationPreference(
        user_id=user_id,
        quiet_hours_start=user_pref.quiet_hours_start if user_pref else "22:30",
        quiet_hours_end=user_pref.quiet_hours_end if user_pref else "07:00",
        daily_cap=initial_cap,
        preferred_tone=normalize_tone(user_pref.notification_tone if user_pref else "gentle"),
    )
    db.add(pref)
    db.commit()
    db.refresh(pref)
    return pref


def serialize_notification_preferences(db: Session, user_id: str) -> dict[str, Any]:
    """Serialize all Phase 7 adaptive notification preferences."""
    pref = get_or_create_notification_prefs(db, user_id)
    hard_limit = max(1, get_settings().notifications_daily_cap_hard_limit)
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
        "daily_cap": min(pref.daily_cap, hard_limit),
        "hard_daily_cap_limit": hard_limit,
        "preferred_tone": pref.preferred_tone,
        "smart_suppression_enabled": pref.smart_suppression_enabled,
        "ignored_categories": dict(pref.ignored_categories or {}),
        "prime_prompt_shown": pref.prime_prompt_shown,
        "quiet_hours_start": pref.quiet_hours_start,
        "quiet_hours_end": pref.quiet_hours_end,
    }


def reset_ignored_category(db: Session, user_id: str, category: str) -> None:
    """Clear the ignored-notification backoff counter for a category."""
    pref = get_or_create_notification_prefs(db, user_id)
    ignored = dict(pref.ignored_categories or {})
    if ignored.get(category, 0) != 0:
        ignored[category] = 0
        pref.ignored_categories = ignored


def mark_notification_read(db: Session, user: User, notification_id: str) -> dict[str, Any]:
    """Mark one user-owned notification read and clear category ignore counter."""
    notif = db.get(Notification, notification_id)
    if notif is None or notif.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="notification_not_found",
            title="Notification Not Found",
            detail="Notification not found.",
        )
    notif.is_read = True
    reset_ignored_category(db, user.id, notif.category)
    db.commit()
    db.refresh(notif)
    return serialize_notification(notif)


def mark_all_notifications_read(db: Session, user: User) -> dict[str, int]:
    """Mark all unread notifications for the user as read."""
    rows = db.scalars(
        select(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))
    ).all()
    for row in rows:
        row.is_read = True
    if rows:
        pref = get_or_create_notification_prefs(db, user.id)
        if pref.ignored_categories:
            pref.ignored_categories = {k: 0 for k in pref.ignored_categories}
    db.commit()
    return {"updated_count": len(rows)}


def register_user_device(
    db: Session,
    user: User,
    *,
    platform: str,
    push_token: str,
    health_provider: str | None = None,
    integrity_verified: bool = False,
) -> dict[str, Any]:
    """Register or refresh an Expo/FCM/APNs device push token on UserDevice."""
    clean_token = push_token.strip()
    existing = db.scalar(
        select(UserDevice).where(
            UserDevice.user_id == user.id,
            UserDevice.push_token == clean_token,
        )
    )
    now = utcnow()
    if existing is None:
        existing = UserDevice(
            user_id=user.id,
            platform=platform,
            push_token=clean_token,
            health_provider=health_provider,
            integrity_verified=integrity_verified,
            last_seen_at=now,
        )
        db.add(existing)
    else:
        existing.platform = platform
        if health_provider is not None:
            existing.health_provider = health_provider
        existing.integrity_verified = existing.integrity_verified or integrity_verified
        existing.last_seen_at = now
    db.commit()
    db.refresh(existing)
    return {
        "device_id": existing.id,
        "platform": existing.platform,
        "push_token_registered": bool(existing.push_token),
        "health_provider": existing.health_provider,
        "integrity_verified": existing.integrity_verified,
        "last_seen_at": format_utc_iso(existing.last_seen_at),
    }
