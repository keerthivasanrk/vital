"""Notification worker routing domain outbox events through the adaptive notification engine."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.core.outbox import OutboxEvent
from app.modules.identity.models import User
from app.modules.platform.notification_engine import dispatch_notification


def _build_event_spec(event_type: str, payload: dict[str, Any]) -> tuple[str, str, str] | None:
    if event_type == "XP_AWARDED":
        activity_code = str(payload.get("activity_code", ""))
        category = "daily_drop" if activity_code == "daily_drop" else "system"
        xp = payload.get("xp_amount", 0)
        lvl = payload.get("level", 1)
        return category, f"+{xp} XP Recorded", f"Steady progress! You are now Level {lvl}."
    if event_type == "WORKOUT_COMPLETED":
        return (
            "recovery",
            "Workout Logged",
            "Session recorded. Hydrate steadily and enjoy a nourishing recovery meal.",
        )
    if event_type == "DAILY_DROP_CLAIMED":
        xp = payload.get("xp_awarded", 20)
        return (
            "daily_drop",
            "Daily Drop Collected",
            f"Thank you for checking in today (+{xp} XP recorded).",
        )
    if event_type == "ACHIEVEMENT_UNLOCKED":
        code = str(payload.get("code", "milestone"))
        return (
            "system",
            "Milestone Trophy Unlocked",
            f"You unlocked a new milestone ({code}) at your own steady pace.",
        )
    if event_type == "RECOVERY_PASS_USED":
        return (
            "recovery",
            "Recovery Pass Applied",
            "Your Rhythm is protected today—rest counts at 100%.",
        )
    return None


def handle_notification_event(db: Session, event: OutboxEvent) -> None:
    """Route supported domain outbox events through the adaptive notification engine."""
    user_id = event.payload.get("user_id")
    if not isinstance(user_id, str) or not user_id:
        return
    spec = _build_event_spec(event.event_type, dict(event.payload))
    if spec is None:
        return
    user = db.get(User, user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        return

    category, title, body = spec
    dispatch_notification(
        db,
        user,
        category=category,
        title_override=title,
        body_override=body,
        commit=False,
    )
