"""API routes for Personal AI Health Intelligence (VITA)."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.coach import service
from app.modules.coach.router_v2 import coach_v2_router
from app.modules.identity.models import User

coach_router = APIRouter(prefix="/coach", tags=["ai-coach"])
coach_router.include_router(coach_v2_router)


class CoachMessageRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = None


class CoachFeedbackRequest(BaseModel):
    recommendation_id: str
    outcome: Literal["accepted", "modified", "skipped"]
    feedback_note: str | None = Field(default=None, max_length=500)


class CoachActionExecuteRequest(BaseModel):
    action_type: str
    payload: dict[str, Any] = Field(default_factory=dict)


class CoachMemoryCreateRequest(BaseModel):
    memory_key: str = Field(min_length=2, max_length=64)
    memory_value: str = Field(min_length=2, max_length=280)


@coach_router.post("/message")
def post_message(
    payload: CoachMessageRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.handle_coach_message(db, user, payload.message, session_id=payload.session_id)


@coach_router.post("/actions/execute")
def execute_action(
    payload: CoachActionExecuteRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.execute_coach_action(
        db, user, action_type=payload.action_type, payload=payload.payload
    )


@coach_router.get("/memories")
def get_memories(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"items": service.list_memories(db, user)}


@coach_router.post("/memories", status_code=status.HTTP_201_CREATED)
def add_memory(
    payload: CoachMemoryCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.save_memory(
        db, user, memory_key=payload.memory_key, memory_value=payload.memory_value
    )


@coach_router.delete("/memories/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_memory(
    memory_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    service.delete_memory(db, user, memory_id)
    return None


@coach_router.get("/recommendations")
def get_recommendations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"recommendations": service.generate_daily_recommendations(db, user)}


@coach_router.post("/feedback")
def post_feedback(
    payload: CoachFeedbackRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.record_recommendation_feedback(
        db,
        user,
        recommendation_id=payload.recommendation_id,
        outcome=payload.outcome,
        feedback_note=payload.feedback_note,
    )


@coach_router.get("/daily-summary")
def daily_summary(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.get_coach_daily_summary(db, user)
