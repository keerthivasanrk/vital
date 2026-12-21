"""Verification worker turning accepted evidence into idempotent XP rewards."""

from sqlalchemy.orm import Session

from app.core.outbox import OutboxEvent
from app.modules.gamification.service import award_xp_server_side
from app.modules.gamification.xp_rules import ACTIVITY_TO_XP_CODE


def handle_verification_event(db: Session, event: OutboxEvent) -> None:
    """Award server-side XP once when an ActivityEvidence item is verified."""
    if event.event_type != "EVIDENCE_VERIFIED":
        return
    user_id = event.payload.get("user_id")
    activity_type = str(event.payload.get("activity_type", ""))
    xp_code = ACTIVITY_TO_XP_CODE.get(activity_type)
    if isinstance(user_id, str) and user_id and xp_code:
        award_xp_server_side(
            db,
            user_id=user_id,
            activity_code=xp_code,
            source_event_key=f"evidence:{event.aggregate_id}",
            evidence_id=event.aggregate_id,
        )
