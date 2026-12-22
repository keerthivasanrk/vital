"""Onboarding First-Win idempotent +15 T0 XP check-in endpoint."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db, utcnow
from app.core.outbox import emit_event, execute_idempotent
from app.core.permissions import get_current_user
from app.modules.gamification.xp_ledger import award_t0_self_report_xp
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.nutrition.hydration import log_hydration_entry

onboarding_router = APIRouter(prefix="/onboarding", tags=["onboarding"])


class FirstWinRequest(BaseModel):
    choice: Literal["log_water", "mobility_starter"]


def claim_onboarding_first_win(
    db: Session, user: User, payload: FirstWinRequest
) -> dict[str, Any]:
    """Award idempotent +15 XP once per user for their onboarding First Win."""
    require_health_consent(db, user.id)
    xp_res = award_t0_self_report_xp(
        db,
        user_id=user.id,
        activity_code="onboarding_first_win",
        source_event_key=f"onboarding_first_win:{user.id}",
        commit=False,
    )

    hydration_logged_ml = 0
    if xp_res["awarded"]:
        if payload.choice == "log_water":
            log_hydration_entry(db, user, amount_ml=250)
            hydration_logged_ml = 250
        user.onboarding_stage = max(user.onboarding_stage, 13)
        user.onboarding_completed = True
        emit_event(
            db,
            event_type="ONBOARDING_FIRST_WIN",
            aggregate_type="user",
            aggregate_id=user.id,
            payload={
                "choice": payload.choice,
                "xp_awarded": xp_res["xp_amount"],
                "completed_at": format_utc_iso(utcnow()),
            },
        )
        db.commit()
    else:
        if not user.onboarding_completed:
            user.onboarding_stage = max(user.onboarding_stage, 13)
            user.onboarding_completed = True
        db.commit()

    return {
        "awarded": xp_res["awarded"],
        "reason": xp_res.get("reason"),
        "choice": payload.choice,
        "xp_awarded": xp_res["xp_amount"],
        "total_xp": xp_res["total_xp"],
        "level": xp_res["level"],
        "title": xp_res["title"],
        "verification_tier": xp_res["verification_tier"],
        "hydration_logged_ml": hydration_logged_ml,
        "onboarding_completed": user.onboarding_completed,
        "message": (
            "First Win recorded (+15 XP). Welcome to your Aura Rhythm!"
            if xp_res["awarded"]
            else "First Win already recorded; your Aura Rhythm is active."
        ),
    }


@onboarding_router.post("/first-win")
def onboarding_first_win(
    payload: FirstWinRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="onboarding:first_win",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=lambda: claim_onboarding_first_win(db, user, payload),
    )
