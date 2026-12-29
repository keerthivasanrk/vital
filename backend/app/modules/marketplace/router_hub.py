"""API routes for Verified Coach Hub: client roster, consent-gated summaries, VITA Assist, and push."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.marketplace import coach_hub_service, payouts_service
from app.modules.marketplace.coach_kyc_service import require_verified_coach
from app.modules.marketplace.models import CoachProfile
from app.modules.marketplace.schemas import (
    CoachCheckInDraftRequest,
    CoachMessageMetaRequest,
    CoachProgramPushRequest,
)

coach_hub_router = APIRouter(prefix="/coach-hub", tags=["coach-hub"])


@coach_hub_router.get("/clients")
def list_clients(
    coach: CoachProfile = Depends(require_verified_coach),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """List coach's enrolled clients and active ConsentGrant scopes (never ungranted health data)."""
    return coach_hub_service.list_coach_clients(db, coach)


@coach_hub_router.get("/clients/{enrollment_id}/summary")
def client_summary(
    enrollment_id: str,
    coach: CoachProfile = Depends(require_verified_coach),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return ONLY consented client sections (403 consent_grant_required if ungranted)."""
    return coach_hub_service.get_client_adherence_summary(db, coach, enrollment_id)


@coach_hub_router.post("/clients/{enrollment_id}/vita-assist-draft")
def vita_assist_draft(
    enrollment_id: str,
    payload: CoachCheckInDraftRequest | None = Body(default=None),
    coach: CoachProfile = Depends(require_verified_coach),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Generate a VITA Coach Assist check-in draft over consented scopes with explicit AI attribution."""
    req = payload or CoachCheckInDraftRequest()
    return coach_hub_service.generate_vita_coach_assist_draft(
        db,
        coach,
        enrollment_id,
        focus_area=req.focus_area,
        coach_prompt=req.coach_prompt,
    )


@coach_hub_router.post("/clients/{enrollment_id}/push-program", status_code=status.HTTP_201_CREATED)
def push_program(
    enrollment_id: str,
    payload: CoachProgramPushRequest,
    coach: CoachProfile = Depends(require_verified_coach),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Push a structured coaching program to an enrolled client and emit COACH_PROGRAM_PUSHED."""
    return coach_hub_service.push_program_and_record_meta(
        db,
        coach,
        enrollment_id,
        title=payload.title,
        plan_kind=payload.plan_kind,
        plan_payload=payload.plan_payload,
        note=payload.note,
        is_ai_assisted=payload.is_ai_assisted,
    )


@coach_hub_router.post("/clients/{enrollment_id}/message-meta", status_code=status.HTTP_201_CREATED)
def create_message_meta(
    enrollment_id: str,
    payload: CoachMessageMetaRequest,
    coach: CoachProfile = Depends(require_verified_coach),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Record explicit AI attribution and safety-filter metadata for a coaching message."""
    return coach_hub_service.record_coach_message_meta(db, coach, enrollment_id, payload)


@coach_hub_router.get("/earnings")
def coach_earnings(
    coach: CoachProfile = Depends(require_verified_coach),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return verified coach earnings summary, India tax withholdings, payouts, and GST invoices."""
    return payouts_service.get_coach_earnings_summary(db, coach)
