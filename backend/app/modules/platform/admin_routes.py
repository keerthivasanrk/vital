"""API routes for Admin Observability, Moderation, and Feature Flag Governance."""

from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db
from app.core.feature_flags import is_enabled, list_flags, set_flag
from app.core.permissions import require_admin, require_moderator
from app.modules.identity.models import User
from app.modules.platform import service
from app.modules.platform.admin_ai_routes import build_vita_ai_metrics
from app.modules.platform.admin_moderation_routes import admin_moderation_router
from app.modules.platform.admin_notification_routes import admin_notification_router
from app.modules.verification.models import ActivityEvidence

admin_router = APIRouter(prefix="/admin", tags=["admin"])
admin_router.include_router(admin_moderation_router)
admin_router.include_router(admin_notification_router)
platform_router = APIRouter(prefix="/platform", tags=["platform"])


class EvidenceReviewRequest(BaseModel):
    decision: Literal["evidence_accepted", "rejected"]
    reason: str = Field(min_length=3, max_length=500)


class FeatureFlagUpdateRequest(BaseModel):
    enabled: bool
    description: str | None = Field(default=None, max_length=255)


@platform_router.get("/feature-flags")
def get_public_feature_flags(db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = list_flags(db)
    flags_map = {row.key: is_enabled(db, row.key) for row in rows}
    return {
        "flags": flags_map,
        "items": [
            {"key": row.key, "enabled": flags_map[row.key], "description": row.description}
            for row in rows
        ],
    }


@admin_router.put("/feature-flags/{key}")
def update_feature_flag(
    key: str,
    payload: FeatureFlagUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = set_flag(db, key, payload.enabled, actor_id=admin.id, description=payload.description)
    return {
        "key": row.key,
        "enabled": is_enabled(db, row.key),
        "db_enabled": row.enabled,
        "description": row.description,
        "updated_at": format_utc_iso(row.updated_at),
    }


@admin_router.get("/overview")
def admin_overview(
    _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_admin_overview(db)


@admin_router.get("/verification/reviews")
def verification_review_queue(
    _: User = Depends(require_moderator), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(ActivityEvidence)
        .where(ActivityEvidence.status == "review_required")
        .order_by(desc(ActivityEvidence.created_at))
        .limit(50)
    ).all()
    return [
        {
            "evidence_id": e.id,
            "user_id": e.user_id,
            "activity_type": e.activity_type,
            "ai_confidence": e.ai_confidence,
            "is_demo": e.is_demo,
            "provider_name": e.provider_name,
            "quality_metrics": e.quality_metrics,
            "status": e.status,
            "created_at": format_utc_iso(e.created_at),
        }
        for e in rows
    ]


@admin_router.post("/verification/{evidence_id}/review")
def admin_review_evidence(
    evidence_id: str,
    payload: EvidenceReviewRequest,
    moderator: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    return service.review_evidence_admin(
        db,
        admin_user=moderator,
        evidence_id=evidence_id,
        decision=payload.decision,
        reason=payload.reason,
    )


@admin_router.get("/ai-metrics")
def ai_monitoring_metrics(
    _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> dict[str, Any]:
    avg_conf = db.scalar(select(func.avg(ActivityEvidence.ai_confidence))) or 0.0
    total_ev = db.scalar(select(func.count(ActivityEvidence.id))) or 0
    accepted = (
        db.scalar(
            select(func.count(ActivityEvidence.id)).where(
                ActivityEvidence.status == "evidence_accepted"
            )
        )
        or 0
    )
    review_req = (
        db.scalar(
            select(func.count(ActivityEvidence.id)).where(
                ActivityEvidence.status == "review_required"
            )
        )
        or 0
    )
    return {
        "verification": {
            "total_submissions": total_ev,
            "accepted": accepted,
            "review_required": review_req,
            "avg_ai_confidence": round(float(avg_conf), 3),
        },
        "vita": build_vita_ai_metrics(db),
    }
