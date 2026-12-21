"""Recommendation worker refreshing coach suggestions on health/meal updates."""

from sqlalchemy.orm import Session

from app.core.outbox import OutboxEvent


def handle_recommendation_event(db: Session, event: OutboxEvent) -> None:
    _ = db, event

