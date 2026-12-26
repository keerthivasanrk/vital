"""Coach and VITA v2 erasure and anonymization helpers for DPDP deletion."""

from sqlalchemy import delete, update
from sqlalchemy.orm import Session

from app.modules.coach.models import (
    CoachMemory,
    CoachMessage,
    CoachSession,
    Recommendation,
    RecommendationOutcome,
    VitaActionPreview,
    VitaAiInvocationLog,
    VitaSafetyEscalation,
)


def erase_coach_and_vita_data(db: Session, user_id: str) -> None:
    """Delete user-owned Coach/VITA v2 rows and anonymize AI invocation logs."""
    db.execute(
        update(VitaAiInvocationLog)
        .where(VitaAiInvocationLog.user_id == user_id)
        .values(user_id=None)
    )
    for model in (
        RecommendationOutcome,
        Recommendation,
        VitaSafetyEscalation,
        VitaActionPreview,
        CoachMessage,
        CoachSession,
        CoachMemory,
    ):
        db.execute(delete(model).where(model.user_id == user_id))
