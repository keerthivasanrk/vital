"""Admin security operations routes mounted at /api/v1/admin/security."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Body, Depends, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import require_admin, require_moderator
from app.modules.identity.models import User
from app.modules.platform import admin_security_service as svc

security_admin_router = APIRouter(prefix="/admin/security", tags=["admin-security"])


class AdminRoleUpdateRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    role: Literal["user", "moderator", "admin", "coach", "verified_coach"]
    note: str = Field(min_length=3, max_length=500)


class AdminSuspendUserRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    suspended: bool
    reason: str = Field(min_length=3, max_length=500)


class AdminUnlockUserRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    note: str | None = Field(default=None, max_length=500)


@security_admin_router.get("/audit-logs")
def get_security_audit_logs(
    action: str | None = Query(default=None, max_length=100),
    target_type: str | None = Query(default=None, max_length=80),
    actor_user_id: str | None = Query(default=None, max_length=36),
    limit: int = Query(default=50, ge=1, le=200),
    _: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return svc.list_audit_logs(
        db,
        action=action,
        target_type=target_type,
        actor_user_id=actor_user_id,
        limit=limit,
    )


@security_admin_router.get("/users")
def list_security_users(
    query: str | None = Query(default=None, max_length=120),
    role: str | None = Query(default=None, max_length=32),
    limit: int = Query(default=50, ge=1, le=200),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return svc.list_masked_users(db, query=query, role=role, limit=limit)


@security_admin_router.post("/users/{user_id}/role")
def update_user_role(
    user_id: str,
    payload: AdminRoleUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return svc.update_user_role_admin(
        db,
        admin=admin,
        target_user_id=user_id,
        new_role=payload.role,
        note=payload.note,
    )


@security_admin_router.post("/users/{user_id}/suspend")
def suspend_user(
    user_id: str,
    payload: AdminSuspendUserRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return svc.set_user_suspension_admin(
        db,
        admin=admin,
        target_user_id=user_id,
        suspended=payload.suspended,
        reason=payload.reason,
    )


@security_admin_router.post("/users/{user_id}/unlock")
def unlock_user(
    user_id: str,
    payload: AdminUnlockUserRequest | None = Body(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return svc.unlock_user_lockout_admin(
        db,
        admin=admin,
        target_user_id=user_id,
        note=payload.note if payload is not None else None,
    )


@security_admin_router.get("/compliance-summary")
def security_compliance_summary(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return svc.get_security_compliance_summary(db)
