"""Food AI worker handling meal capture & recognition outbox events."""

import logging

from sqlalchemy.orm import Session

from app.core.outbox import OutboxEvent, record_audit
from app.modules.verification.models import ActivityEvidence

logger = logging.getLogger("vital.food_worker")


def handle_food_event(db: Session, event: OutboxEvent) -> None:
    """Process meal capture/recognition outbox events without fabricating missing meals."""
    evidence_id = event.payload.get("evidence_id")
    if isinstance(evidence_id, str) and evidence_id:
        ev = db.get(ActivityEvidence, evidence_id)
        if ev is not None and ev.quality_metrics is not None and not ev.quality_metrics.get("quality_ok", False):
            logger.info("Skipping meal enrichment for low-quality evidence=%s", evidence_id)
            return

    if event.event_type == "MEAL_CONFIRMED":
        user_id = event.payload.get("user_id")
        record_audit(
            db,
            actor_user_id=str(user_id) if user_id else None,
            action="MEAL_CONFIRMED_PROCESSED",
            target_type="meal",
            target_id=event.aggregate_id,
            details={"meal_type": event.payload.get("meal_type")},
        )
