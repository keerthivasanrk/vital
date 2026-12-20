"""Notification worker generating contextual notifications from domain events."""

from sqlalchemy.orm import Session

from app.core.outbox import OutboxEvent
from app.modules.platform.models import Notification


def handle_notification_event(db: Session, event: OutboxEvent) -> None:
    user_id = event.payload.get("user_id")
    if not user_id:
        return
    if event.event_type == "XP_AWARDED":
        xp = event.payload.get("xp_amount", 0)
        lvl = event.payload.get("level", 1)
        db.add(
            Notification(
                user_id=user_id,
                category="gamification",
                title=f"+{xp} XP Earned",
                body=f"Great consistency! You are now Level {lvl}.",
            )
        )
    elif event.event_type == "WORKOUT_COMPLETED":
        db.add(
            Notification(
                user_id=user_id,
                category="fitness",
                title="Workout Completed",
                body="Session logged! Remember to hydrate and log your recovery meal.",
            )
        )

