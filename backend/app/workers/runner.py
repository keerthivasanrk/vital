"""Outbox dispatcher runner for local/SQS worker pool."""

import logging
import time

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, utcnow
from app.core.outbox import OutboxEvent
from app.workers.food_worker import handle_food_event
from app.workers.notification_worker import handle_notification_event
from app.workers.recommendation_worker import handle_recommendation_event
from app.workers.verification_worker import handle_verification_event

logger = logging.getLogger("vital.worker")


def process_pending_outbox(db: Session, batch_size: int = 50) -> int:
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
            if ev.event_type in {"XP_AWARDED", "WORKOUT_COMPLETED"}:
                handle_notification_event(db, ev)
            if ev.event_type in {
                "HEALTH_TARGET_UPDATED",
                "GOAL_CREATED",
                "MEAL_LOGGED",
                "MEAL_CONFIRMED",
                "ACTIVITY_CAPTURED",
                "SLEEP_LOGGED",
                "READINESS_CHECKED_IN",
            }:
                handle_recommendation_event(db, ev)

            ev.status = "processed"
            ev.processed_at = utcnow()
            processed += 1
        except Exception as exc:
            ev.attempts += 1
            ev.last_error = str(exc)
            if ev.attempts >= 5:
                ev.status = "failed"
        db.commit()
    return processed


if __name__ == "__main__":
    while True:
        with SessionLocal() as session:
            count = process_pending_outbox(session)
        if count == 0:
            time.sleep(2.0)

