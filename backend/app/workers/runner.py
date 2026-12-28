"""Outbox dispatcher and scheduled reminder runner for local/SQS worker pool."""

import logging
import time

import httpx
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import OutboxEvent
from app.workers.food_worker import handle_food_event
from app.workers.notification_worker import handle_notification_event
from app.workers.recommendation_worker import handle_recommendation_event
from app.workers.scheduled_worker import process_due_scheduled_tasks
from app.workers.verification_worker import handle_verification_event

logger = logging.getLogger("vital.worker")

_NOTIFICATION_EVENT_TYPES = frozenset(
    {
        "XP_AWARDED",
        "WORKOUT_COMPLETED",
        "DAILY_DROP_CLAIMED",
        "ACHIEVEMENT_UNLOCKED",
        "RECOVERY_PASS_USED",
    }
)
_RECOMMENDATION_EVENT_TYPES = frozenset(
    {
        "HEALTH_TARGET_UPDATED",
        "GOAL_CREATED",
        "MEAL_LOGGED",
        "MEAL_CONFIRMED",
        "ACTIVITY_CAPTURED",
        "SLEEP_LOGGED",
        "READINESS_CHECKED_IN",
    }
)


def process_pending_outbox(db: Session, batch_size: int = 50) -> int:
    """Drain pending OutboxEvent rows into food, verification, notification, and coach handlers."""
    events = db.scalars(
        select(OutboxEvent)
        .where(OutboxEvent.status == "pending")
        .order_by(OutboxEvent.created_at.asc())
        .limit(batch_size)
    ).all()

    processed = 0
    for ev in events:
        try:
            if ev.event_type in {"MEAL_CAPTURED", "MEAL_RECOGNISED", "MEAL_CONFIRMED"}:
                handle_food_event(db, ev)
            if ev.event_type == "EVIDENCE_VERIFIED":
                handle_verification_event(db, ev)
            if ev.event_type in _NOTIFICATION_EVENT_TYPES:
                handle_notification_event(db, ev)
            if ev.event_type in _RECOMMENDATION_EVENT_TYPES:
                handle_recommendation_event(db, ev)

            ev.status = "processed"
            ev.processed_at = utcnow()
            processed += 1
        except (
            VitalAppError,
            SQLAlchemyError,
            httpx.HTTPError,
            OSError,
            ValueError,
            TypeError,
            KeyError,
            RuntimeError,
        ) as exc:
            ev.attempts += 1
            ev.last_error = str(exc)
            if ev.attempts >= 5:
                ev.status = "failed"
        db.commit()
    return processed


def run_worker_cycle(db: Session, batch_size: int = 50) -> dict[str, int]:
    """Run one cycle of outbox event dispatch and due scheduled reminder processing."""
    outbox_count = process_pending_outbox(db, batch_size=batch_size)
    scheduled_count = process_due_scheduled_tasks(db, batch_size=batch_size)
    return {"outbox_processed": outbox_count, "scheduled_processed": scheduled_count}


if __name__ == "__main__":
    while True:
        with SessionLocal() as session:
            counts = run_worker_cycle(session)
        if counts["outbox_processed"] == 0 and counts["scheduled_processed"] == 0:
            time.sleep(2.0)
