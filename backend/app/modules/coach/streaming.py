"""Server-Sent Events (SSE) streaming wrapper for VITA v2 turns."""

import json
from collections.abc import Iterator
from typing import Any

from sqlalchemy.orm import Session

from app.modules.coach.orchestrator import handle_coach_message_v2
from app.modules.identity.models import User


def _sse_frame(event_name: str, payload: dict[str, Any]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def stream_coach_response(
    db: Session,
    user: User,
    message: str,
    *,
    session_id: str | None = None,
) -> Iterator[str]:
    """Yield SSE frames (tool_status, token, cards, done) for a VITA v2 turn."""
    yield _sse_frame("tool_status", {"status": "evaluating_safety_and_context"})
    result = handle_coach_message_v2(db, user, message, session_id=session_id)

    for trace in result.get("tool_traces", []):
        yield _sse_frame("tool_status", dict(trace))

    words = result["reply"].split(" ")
    chunk_size = 4
    for idx in range(0, len(words), chunk_size):
        piece = " ".join(words[idx : idx + chunk_size])
        if idx + chunk_size < len(words):
            piece += " "
        yield _sse_frame("token", {"text": piece})

    yield _sse_frame(
        "cards",
        {
            "rich_cards": result.get("rich_cards", []),
            "citations": result.get("citations", []),
            "action_preview": result.get("action_preview"),
            "pending_action": result.get("pending_action"),
            "safety_escalation": result.get("safety_escalation"),
        },
    )
    yield _sse_frame("done", result)
