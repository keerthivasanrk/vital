"""Admin & moderator routes for IT Rules 2021 moderation SLA queues, multi-target actions, and appeals."""

from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import require_moderator
from app.modules.identity.models import User
from app.modules.platform import admin_moderation_service as mod_service

admin_moderation_router = APIRouter(prefix="/moderation", tags=["admin"])


class ModerationActionRequest(BaseModel):
    action: Literal["hide_content", "warn_user", "suspend_user", "escalate_csam", "dismiss"]
    note: str = Field(min_length=3, max_length=500)


class AppealResolveRequest(BaseModel):
    decision: Literal["upheld", "overturned"]
    note: str = Field(min_length=3, max_length=500)


@admin_moderation_router.get("/reports")
def list_reports(
    status: str | None = Query(default=None),
    priority_tier: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
    _: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    return mod_service.list_moderation_reports(
        db, status_filter=status, priority_tier=priority_tier, limit=limit
    )


@admin_moderation_router.post("/reports/{report_id}/hide-post")
def hide_reported_post(
    report_id: str,
    moderator: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    return mod_service.hide_reported_post_admin(db, moderator=moderator, report_id=report_id)


@admin_moderation_router.post("/reports/{report_id}/action")
def action_moderation_report(
    report_id: str,
    payload: ModerationActionRequest,
    moderator: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return mod_service.apply_moderation_action(
        db, moderator=moderator, report_id=report_id, action=payload.action, note=payload.note
    )


@admin_moderation_router.get("/appeals")
def list_appeals(
    status: str | None = Query(default=None),
    _: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return {"items": mod_service.list_moderation_appeals(db, status_filter=status)}


@admin_moderation_router.post("/appeals/{appeal_id}/resolve")
def resolve_appeal(
    appeal_id: str,
    payload: AppealResolveRequest,
    moderator: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return mod_service.resolve_moderation_appeal(
        db, moderator=moderator, appeal_id=appeal_id, decision=payload.decision, note=payload.note
    )
