"""Admin routes for notification observability, global kill switch, and fraud signals."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import require_admin, require_moderator
from app.modules.identity.models import User
from app.modules.platform import admin_notification_service as svc

admin_notification_router = APIRouter(tags=["admin"])


class KillSwitchToggleRequest(BaseModel):
    enabled: bool
    note: str = Field(min_length=3, max_length=500)


class FraudSignalAckRequest(BaseModel):
    note: str = Field(default="", max_length=500)


@admin_notification_router.get("/notifications/metrics")
def notification_metrics(
    _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return svc.get_admin_notification_metrics(db)


@admin_notification_router.post("/notifications/kill-switch")
def notification_kill_switch(
    payload: KillSwitchToggleRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return svc.toggle_notification_kill_switch(
        db, admin=admin, enabled=payload.enabled, note=payload.note
    )


@admin_notification_router.get("/verification/fraud-signals")
def verification_fraud_signals(
    signal_type: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    acknowledged: bool | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
    _: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return svc.list_verification_fraud_signals(
        db,
        signal_type=signal_type,
        severity=severity,
        acknowledged=acknowledged,
        limit=limit,
    )


@admin_notification_router.post("/verification/fraud-signals/{signal_id}/acknowledge")
def acknowledge_fraud_signal(
    signal_id: str,
    payload: FraudSignalAckRequest | None = None,
    moderator: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return svc.acknowledge_verification_fraud_signal(
        db,
        moderator=moderator,
        signal_id=signal_id,
        note=payload.note if payload is not None else "",
    )
