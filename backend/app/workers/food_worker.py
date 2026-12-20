"""Food AI worker handling meal capture & recognition events."""

from sqlalchemy.orm import Session
from app.core.outbox import OutboxEvent


def handle_food_event(db: Session, event: OutboxEvent) -> None:
    # Hook for async GPU vision segmentation / nutrition enrichment
    _ = db, event

