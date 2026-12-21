"""Activity session logging (walking, running, cycling, yoga, sleep, cooking)."""

from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.fitness.models import ActivitySession
from app.modules.fitness.schemas import ActivityLogRequest
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.verification.models import ActivityEvidence


def log_activity(db: Session, user: User, payload: ActivityLogRequest) -> ActivitySession:
    """Log walking/running/cycling/hydration/yoga/sleep/cooking with optional evidence check."""
    require_health_consent(db, user.id)
    if payload.evidence_id is not None:
        ev = db.get(ActivityEvidence, payload.evidence_id)
        if not ev:
            raise VitalAppError(
                status_code=404,
                error_code="evidence_not_found",
                title="Evidence Not Found",
                detail="Referenced activity evidence was not found.",
            )
        if ev.user_id != user.id:
            raise VitalAppError(
                status_code=403,
                error_code="evidence_forbidden",
                title="Evidence Access Denied",
                detail="Activity evidence belongs to another user.",
            )
        if ev.status != "evidence_accepted":
            raise VitalAppError(
                status_code=400,
                error_code="evidence_not_accepted",
                title="Evidence Not Accepted",
                detail="Activity evidence must be accepted before linking.",
            )

    act = ActivitySession(
        user_id=user.id,
        activity_type=payload.activity_type,
        duration_minutes=payload.duration_minutes,
        distance_km=payload.distance_km,
        steps=payload.steps,
        hydration_ml=payload.hydration_ml,
        gps_summary=payload.gps_summary,
        sensor_supported=payload.sensor_supported,
        evidence_id=payload.evidence_id,
    )
    db.add(act)
    db.flush()
    emit_event(
        db,
        event_type="ACTIVITY_CAPTURED",
        aggregate_type="activity_session",
        aggregate_id=act.id,
        payload={
            "user_id": user.id,
            "activity_type": act.activity_type,
            "hydration_ml": act.hydration_ml,
            "steps": act.steps,
        },
    )
    db.commit()
    db.refresh(act)
    return act
