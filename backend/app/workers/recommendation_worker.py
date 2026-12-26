"""Recommendation worker refreshing proactive coach insights on health, meal, and activity updates."""

from typing import Final

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.outbox import OutboxEvent
from app.modules.coach.models import Recommendation
from app.modules.coach.proactive import get_proactive_insights
from app.modules.identity.models import User

_REFRESH_EVENT_TYPES: Final[frozenset[str]] = frozenset(
    {
        "MEAL_LOGGED",
        "MEAL_CONFIRMED",
        "ACTIVITY_CAPTURED",
        "SLEEP_LOGGED",
        "READINESS_CHECKED_IN",
        "HEALTH_TARGET_UPDATED",
        "GOAL_CREATED",
    }
)


def handle_recommendation_event(db: Session, event: OutboxEvent) -> None:
    """Refresh capped proactive recommendations when nutrition, activity, or target events process."""
    if event.event_type not in _REFRESH_EVENT_TYPES:
        return
    user_id = event.payload.get("user_id")
    if not isinstance(user_id, str) or not user_id:
        return
    user = db.get(User, user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        return

    insights = get_proactive_insights(db, user)
    if not insights["items"]:
        return

    top = insights["items"][0]
    day_block = insights["day_block"]
    local_date = insights["local_date"]

    recent = db.scalars(
        select(Recommendation)
        .where(Recommendation.user_id == user.id, Recommendation.status == "suggested")
        .order_by(desc(Recommendation.created_at))
        .limit(10)
    ).all()
    existing = next(
        (
            r
            for r in recent
            if (r.suggested_action or {}).get("local_date") == local_date
            and (r.suggested_action or {}).get("day_block") == day_block
        ),
        None,
    )
    action_payload = {
        **dict(top.get("suggested_action") or {}),
        "local_date": local_date,
        "day_block": day_block,
        "source_event_type": event.event_type,
    }
    if existing is not None:
        existing.category = top["category"]
        existing.title = top["title"]
        existing.message = top["message"]
        existing.suggested_action = action_payload
    else:
        db.add(
            Recommendation(
                user_id=user.id,
                category=top["category"],
                title=top["title"],
                message=top["message"],
                suggested_action=action_payload,
                status="suggested",
            )
        )
    db.commit()
