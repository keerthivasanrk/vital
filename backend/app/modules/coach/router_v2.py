"""VITA v2 routes: SSE streaming, history, preferences, insights, memory edit, preview commit/undo, voice."""

import re
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.modules.coach import service
from app.modules.coach.history import get_coach_history
from app.modules.coach.streaming import stream_coach_response
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserPreference

coach_v2_router = APIRouter()


class CoachStreamRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = None


class CoachPreferencesUpdateRequest(BaseModel):
    vita_tone: Literal["gentle", "coach", "hype", "minimalist", "direct", "quiet"] | None = None
    vita_language: Literal["en", "hi", "ta"] | None = None
    muted_insight_categories: list[str] | None = None


class CoachMemoryUpdateRequest(BaseModel):
    memory_value: str = Field(min_length=2, max_length=280)


class VoiceTurnRequest(BaseModel):
    transcript: str = Field(min_length=1, max_length=2000)
    language: Literal["en", "hi", "ta"] | None = None
    session_id: str | None = None


def _build_speech_summary(reply_text: str) -> str:
    cleaned = re.sub(r"[*_`#]+", "", reply_text)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) <= 280:
        return cleaned
    clipped = cleaned[:277].rsplit(" ", 1)[0].rstrip(",.;:")
    return f"{clipped}..."


@coach_v2_router.post("/message/stream")
def stream_message(
    payload: CoachStreamRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    require_health_consent(db, user.id)
    return StreamingResponse(
        stream_coach_response(db, user, payload.message, session_id=payload.session_id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@coach_v2_router.get("/history")
def get_history(
    limit: int = Query(default=50, ge=1, le=200),
    session_id: str | None = Query(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return get_coach_history(db, user, limit=limit, session_id=session_id)


@coach_v2_router.put("/preferences")
def update_coach_preferences(
    payload: CoachPreferencesUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if prefs is None:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
        db.flush()
    if payload.vita_tone is not None:
        prefs.vita_tone = payload.vita_tone
    if payload.vita_language is not None:
        prefs.vita_language = payload.vita_language
    if payload.muted_insight_categories is not None:
        prefs.muted_insight_categories = [
            c.strip().lower() for c in payload.muted_insight_categories if c and c.strip()
        ]
    db.commit()
    db.refresh(prefs)
    return {
        "vita_tone": prefs.vita_tone,
        "vita_language": prefs.vita_language,
        "muted_insight_categories": list(prefs.muted_insight_categories or []),
        "updated_at": format_utc_iso(prefs.updated_at),
    }


@coach_v2_router.get("/insights")
def get_insights(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    require_health_consent(db, user.id)
    return service.get_proactive_insights(db, user)


@coach_v2_router.put("/memories/{memory_id}")
def edit_memory(
    memory_id: str,
    payload: CoachMemoryUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.update_memory(db, user, memory_id, payload.memory_value)


@coach_v2_router.post("/previews/{preview_id}/commit")
def commit_preview(
    preview_id: str,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="coach:preview:commit",
        idempotency_key=idempotency_key,
        payload={"preview_id": preview_id},
        fn=lambda: service.commit_action_preview(
            db, user, preview_id, idempotency_key=idempotency_key
        ),
    )


@coach_v2_router.post("/previews/{preview_id}/undo")
def undo_preview(
    preview_id: str,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="coach:preview:undo",
        idempotency_key=idempotency_key,
        payload={"preview_id": preview_id},
        fn=lambda: service.undo_action_preview(db, user, preview_id),
    )


@coach_v2_router.post("/voice-turn")
def post_voice_turn(
    payload: VoiceTurnRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if not is_enabled(db, "vita_voice", default=True):
        raise VitalAppError(
            status_code=403,
            error_code="vita_voice_disabled",
            title="VITA Voice Disabled",
            detail="VITA voice interaction is currently disabled.",
        )
    res = service.handle_coach_message_v2(
        db,
        user,
        payload.transcript,
        session_id=payload.session_id,
        language_override=payload.language,
    )
    return {
        **res,
        "transcript": payload.transcript,
        "speech_summary": _build_speech_summary(res["reply"]),
    }
