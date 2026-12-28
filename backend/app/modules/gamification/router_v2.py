"""Phase 7 Gamification v2 API routes: Trophies, Rhythm, Rewards, Daily Drop, Leagues, Flex, Widgets."""

from typing import Any

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.modules.gamification import service
from app.modules.identity.models import User

router_v2 = APIRouter()


class RhythmGoalUpdateRequest(BaseModel):
    weekly_goal_days: int = Field(ge=3, le=7)


class FlexCardCreateRequest(BaseModel):
    card_kind: str = Field(default="rhythm", max_length=32)
    template_key: str = Field(default="aura_dark", max_length=48)
    title: str | None = Field(default=None, max_length=160)
    metric_summary: str | None = Field(default=None, max_length=200)
    hide_body_weight: bool = True


@router_v2.get("/achievements")
def list_achievements_v2(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.list_user_trophies(db, user.id)


@router_v2.get("/rhythm")
def get_rhythm(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_rhythm_summary(db, user)


@router_v2.put("/rhythm/goal")
def put_rhythm_goal(
    payload: RhythmGoalUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.update_rhythm_goal(db, user, payload.weekly_goal_days)


@router_v2.post("/rhythm/recovery-pass")
def post_recovery_pass(
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="gamification:recovery_pass",
        idempotency_key=idempotency_key,
        payload={},
        fn=lambda: service.use_recovery_pass(db, user),
    )


@router_v2.get("/rewards")
def get_rewards(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.list_rewards(db, user)


@router_v2.post("/rewards/{code}/equip")
def post_equip_reward(
    code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.equip_cosmetic_reward(db, user, code)


@router_v2.get("/daily-drop")
def get_daily_drop(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_daily_drop_status(db, user)


@router_v2.post("/daily-drop/claim")
def post_daily_drop_claim(
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="gamification:daily_drop_claim",
        idempotency_key=idempotency_key,
        payload={},
        fn=lambda: service.claim_daily_drop(db, user, idempotency_key=idempotency_key),
    )


@router_v2.get("/leagues")
def get_leagues(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_league_overview(db, user)


@router_v2.get("/flex-cards")
def get_flex_cards(
    limit: int = Query(default=20, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.list_flex_cards(db, user, limit=limit)


@router_v2.post("/flex-cards", status_code=status.HTTP_201_CREATED)
def post_flex_card(
    payload: FlexCardCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.create_flex_card(
        db,
        user,
        card_kind=payload.card_kind,
        template_key=payload.template_key,
        title=payload.title,
        metric_summary=payload.metric_summary,
        hide_body_weight=payload.hide_body_weight,
    )


@router_v2.get("/widgets/snapshot")
def get_widgets_snapshot(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_widget_snapshot(db, user)
