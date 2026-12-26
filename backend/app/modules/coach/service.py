"""Context-aware VITA AI Health Intelligence service facade."""

from typing import Any

from sqlalchemy.orm import Session

from app.modules.coach.actions import (
    execute_coach_action,
    get_coach_daily_summary,
    record_recommendation_feedback,
)
from app.modules.coach.memories import delete_memory, list_memories, save_memory, update_memory
from app.modules.coach.orchestrator import handle_coach_message_v2
from app.modules.coach.previews import (
    commit_action_preview,
    list_action_previews,
    undo_action_preview,
)
from app.modules.coach.proactive import get_proactive_insights
from app.modules.coach.recommendations import generate_daily_recommendations
from app.modules.identity.models import User

__all__ = [
    "commit_action_preview",
    "delete_memory",
    "execute_coach_action",
    "generate_daily_recommendations",
    "get_coach_daily_summary",
    "get_proactive_insights",
    "handle_coach_message",
    "handle_coach_message_v2",
    "list_action_previews",
    "list_memories",
    "record_recommendation_feedback",
    "save_memory",
    "undo_action_preview",
    "update_memory",
]


def handle_coach_message(
    db: Session,
    user: User,
    message: str,
    *,
    session_id: str | None = None,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Handle a VITA Coach turn via the VITA v2 orchestrator with full backward compatibility."""
    return handle_coach_message_v2(
        db,
        user,
        message,
        session_id=session_id,
        idempotency_key=idempotency_key,
    )
