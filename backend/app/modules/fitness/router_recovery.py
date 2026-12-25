"""API routes for REST sleep logs, readiness check-ins, guided recovery protocols, and planned rest."""

from typing import Any

from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.modules.fitness import recovery_service
from app.modules.fitness.schemas_recovery import (
    PlannedRecoveryDayRequest,
    ReadinessCheckinRequest,
    RecoverySessionCreateRequest,
    SleepLogCreateRequest,
)
from app.modules.identity.models import User

recovery_router = APIRouter(prefix="/recovery", tags=["recovery"])


@recovery_router.get("/overview")
def recovery_overview(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return recovery_service.get_recovery_overview(db, user)


@recovery_router.get("/sleep")
def sleep_list(
    days: int = Query(default=14, ge=1, le=90),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return recovery_service.list_sleep_logs(db, user, days=days)


@recovery_router.post("/sleep", status_code=status.HTTP_201_CREATED)
def sleep_create(
    payload: SleepLogCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return recovery_service.log_sleep(db, user, payload)


@recovery_router.get("/readiness")
def readiness_list(
    days: int = Query(default=14, ge=1, le=90),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return recovery_service.list_readiness_checkins(db, user, days=days)


@recovery_router.post("/readiness", status_code=status.HTTP_201_CREATED)
def readiness_submit(
    payload: ReadinessCheckinRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return recovery_service.submit_readiness_checkin(db, user, payload)


@recovery_router.post("/sessions", status_code=status.HTTP_201_CREATED)
def recovery_session_create(
    payload: RecoverySessionCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return recovery_service.log_recovery_session(db, user, payload)


@recovery_router.post("/planned-day")
def recovery_planned_day(
    payload: PlannedRecoveryDayRequest | None = Body(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    note = payload.note if payload is not None else None
    return recovery_service.activate_planned_recovery_day(db, user, note=note)
