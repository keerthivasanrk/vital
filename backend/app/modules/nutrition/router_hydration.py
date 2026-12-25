"""FLOW v2 hydration, beverage, bottle presets, history, and smart reminder routes."""

from typing import Any

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.nutrition import service
from app.modules.nutrition.hydration_beverages import HydrationBeverageType

hydration_router = APIRouter(prefix="/hydration", tags=["nutrition-hydration"])


class HydrationLogRequest(BaseModel):
    amount_ml: int = Field(ge=50, le=3000)
    evidence_id: str | None = None
    beverage_type: HydrationBeverageType = "water"
    hydration_factor: float | None = Field(default=None, ge=0.5, le=1.5)
    electrolytes: dict[str, float] | None = None
    note: str | None = Field(default=None, max_length=280)


class HydrationPresetUpsertRequest(BaseModel):
    id: str | None = None
    label: str = Field(min_length=1, max_length=80)
    volume_ml: int = Field(ge=25, le=3000)
    beverage_type: HydrationBeverageType = "water"
    is_default: bool = False


@hydration_router.get("/today")
def hydration_today(
    hot_climate: bool = Query(default=False),
    exercise_minutes: int = Query(default=0, ge=0, le=300),
    clinician_limit_ml: int | None = Query(default=None, ge=500, le=6000),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_hydration_today(
        db,
        user,
        hot_climate=hot_climate,
        exercise_minutes=exercise_minutes,
        clinician_limit_ml=clinician_limit_ml,
    )


@hydration_router.post("/log", status_code=status.HTTP_201_CREATED)
def hydration_log(
    payload: HydrationLogRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="nutrition:log_hydration",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=lambda: service.log_hydration_entry(
            db,
            user,
            amount_ml=payload.amount_ml,
            evidence_id=payload.evidence_id,
            beverage_type=payload.beverage_type,
            hydration_factor=payload.hydration_factor,
            electrolytes=payload.electrolytes,
            note=payload.note,
        ),
    )


@hydration_router.delete("/log/{entry_id}")
def hydration_delete(
    entry_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.delete_hydration_entry(db, user, entry_id)


@hydration_router.get("/history")
def hydration_history(
    days: int = Query(default=7, ge=1, le=90),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_hydration_history(db, user, days=days)


@hydration_router.get("/presets")
def hydration_presets_list(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return {"presets": service.list_hydration_presets(db, user.id)}


@hydration_router.post("/presets", status_code=status.HTTP_201_CREATED)
def hydration_presets_upsert(
    payload: HydrationPresetUpsertRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.upsert_hydration_preset(db, user.id, payload)


@hydration_router.delete("/presets/{preset_id}")
def hydration_presets_delete(
    preset_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.delete_hydration_preset(db, user.id, preset_id)


@hydration_router.get("/reminders")
def hydration_reminders(
    hot_climate: bool = Query(default=False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_hydration_reminders(db, user, hot_climate=hot_climate)
