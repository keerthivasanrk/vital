"""Coach session and message history retrieval."""

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.errors import VitalAppError
from app.modules.coach.models import CoachMessage, CoachSession
from app.modules.identity.models import User


def get_coach_history(
    db: Session, user: User, *, limit: int = 50, session_id: str | None = None
) -> dict[str, Any]:
    """Return user's requested or latest CoachSession alongside chronological messages."""
    if session_id:
        session = db.get(CoachSession, session_id)
        if session is None or session.user_id != user.id:
            raise VitalAppError(
                status_code=404,
                error_code="coach_session_not_found",
                title="Coach Session Not Found",
                detail="Coach session not found.",
            )
    else:
        session = db.scalar(
            select(CoachSession)
            .where(CoachSession.user_id == user.id)
            .order_by(desc(CoachSession.created_at))
        )

    sessions_rows = db.scalars(
        select(CoachSession)
        .where(CoachSession.user_id == user.id)
        .order_by(desc(CoachSession.created_at))
        .limit(20)
    ).all()

    messages_rows: list[CoachMessage] = []
    if session is not None:
        recent = list(
            db.scalars(
                select(CoachMessage)
                .where(CoachMessage.session_id == session.id, CoachMessage.user_id == user.id)
                .order_by(desc(CoachMessage.created_at))
                .limit(limit)
            ).all()
        )
        messages_rows = list(reversed(recent))

    return {
        "session": (
            {
                "id": session.id,
                "title": session.title,
                "locale": session.locale,
                "tone": session.tone,
                "created_at": format_utc_iso(session.created_at),
                "updated_at": format_utc_iso(session.updated_at),
            }
            if session
            else None
        ),
        "messages": [
            {
                "id": m.id,
                "session_id": m.session_id,
                "role": m.role,
                "content": m.content,
                "grounded_context": m.grounded_context,
                "rich_cards": m.rich_cards,
                "citations": m.citations,
                "tool_traces": m.tool_traces,
                "safety_flags": m.safety_flags,
                "created_at": format_utc_iso(m.created_at),
            }
            for m in messages_rows
        ],
        "sessions": [
            {
                "id": s.id,
                "title": s.title,
                "locale": s.locale,
                "tone": s.tone,
                "created_at": format_utc_iso(s.created_at),
            }
            for s in sessions_rows
        ],
    }
