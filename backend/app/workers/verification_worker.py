"""Verification worker turning accepted evidence into idempotent XP rewards."""

from sqlalchemy.orm import Session

from app.core.outbox import OutboxEvent
from app.modules.gamification.service import award_xp_server_side

ACTIVITY_TO_XP_CODE = {
    "gym": "complete_workout",
    "home_workout": "complete_workout",
    "calisthenics": "complete_workout",
    "yoga": "complete_workout",
    "running": "movement_goal",
    "cycling": "movement_goal",
    "drinking_water": "hydration_target",
    "eating_breakfast": "meal_logging",
    "eating_lunch": "meal_logging",
    "eating_dinner": "meal_logging",
}


def handle_verification_event(db: Session, event: OutboxEvent) -> None:
    if event.event_type != "EVIDENCE_VERIFIED":
        return
    user_id = event.payload.get("user_id")
    activity_type = event.payload.get("activity_type", "")
    xp_code = ACTIVITY_TO_XP_CODE.get(activity_type)
    if user_id and xp_code:
        award_xp_server_side(
            db,
            user_id=user_id,
            activity_code=xp_code,
            source_event_key=f"evidence:{event.aggregate_id}",
            evidence_id=event.aggregate_id,
        )

