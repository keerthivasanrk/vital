"""Quick actions executed directly on delivered notifications."""

from __future__ import annotations

from datetime import timedelta
from enum import StrEnum
from typing import Any, assert_never

from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.modules.identity.models import User
from app.modules.nutrition.hydration import log_hydration_entry
from app.modules.platform.models import Notification, ScheduledTask
from app.modules.platform.notification_preferences_service import (
    get_or_create_notification_prefs,
    reset_ignored_category,
    serialize_notification,
)


class NotificationAction(StrEnum):
    """Supported quick actions on delivered notifications."""

    ADD_WATER_250ML = "add_water_250ml"
    MARK_DONE = "mark_done"
    SNOOZE_30M = "snooze_30m"
    DISMISS = "dismiss"


def execute_notification_action(
    db: Session,
    user: User,
    notification_id: str,
    action: str,
) -> dict[str, Any]:
    """Execute an inline notification action deterministically and update read/ignore state."""
    notif = db.get(Notification, notification_id)
    if notif is None or notif.user_id != user.id:
        raise VitalAppError(
            status_code=404,
            error_code="notification_not_found",
            title="Notification Not Found",
            detail="Notification not found.",
        )
    try:
        parsed = NotificationAction(action.strip().lower())
    except ValueError as exc:
        raise VitalAppError(
            status_code=400,
            error_code="unsupported_notification_action",
            title="Unsupported Notification Action",
            detail=f"Unsupported notification action: {action}",
        ) from exc

    match parsed:
        case NotificationAction.ADD_WATER_250ML:
            hyd_entry = log_hydration_entry(
                db,
                user,
                amount_ml=250,
                beverage_type="water",
                note="Logged via notification quick action",
            )
            notif.is_read = True
            notif.dismissed_at = utcnow()
            reset_ignored_category(db, user.id, notif.category)
            db.commit()
            db.refresh(notif)
            return {
                "action": parsed.value,
                "applied": True,
                "hydration_entry": hyd_entry,
                "notification": serialize_notification(notif),
            }
        case NotificationAction.MARK_DONE:
            notif.is_read = True
            notif.dismissed_at = utcnow()
            reset_ignored_category(db, user.id, notif.category)
            db.commit()
            db.refresh(notif)
            return {
                "action": parsed.value,
                "applied": True,
                "notification": serialize_notification(notif),
            }
        case NotificationAction.SNOOZE_30M:
            snoozed_until = utcnow() + timedelta(minutes=30)
            task = ScheduledTask(
                user_id=user.id,
                task_type="notification_snooze",
                scheduled_for=snoozed_until,
                status="pending",
                payload={
                    "category": notif.category,
                    "source_notification_id": notif.id,
                    "deep_link": notif.deep_link,
                    "tone": notif.tone,
                },
            )
            db.add(task)
            notif.is_read = True
            notif.dismissed_at = utcnow()
            db.commit()
            db.refresh(task)
            db.refresh(notif)
            return {
                "action": parsed.value,
                "applied": True,
                "task_id": task.id,
                "snoozed_until": format_utc_iso(snoozed_until),
                "notification": serialize_notification(notif),
            }
        case NotificationAction.DISMISS:
            pref = get_or_create_notification_prefs(db, user.id)
            ignored = dict(pref.ignored_categories or {})
            new_count = int(ignored.get(notif.category, 0)) + 1
            ignored[notif.category] = new_count
            pref.ignored_categories = ignored
            notif.is_read = True
            notif.dismissed_at = utcnow()
            db.commit()
            db.refresh(notif)
            return {
                "action": parsed.value,
                "applied": True,
                "ignored_count": new_count,
                "notification": serialize_notification(notif),
            }
        case unreachable:
            assert_never(unreachable)
