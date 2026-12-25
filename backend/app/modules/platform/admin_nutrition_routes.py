"""Admin and moderator routes for nutrition error reports and custom food moderation."""

from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import format_utc_iso, get_db, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.core.permissions import require_moderator
from app.modules.identity.models import User
from app.modules.nutrition.models import Food, FoodErrorReport

admin_nutrition_router = APIRouter(prefix="/admin/nutrition", tags=["admin-nutrition"])


class ResolveFoodReportRequest(BaseModel):
    action: Literal["resolved_updated", "dismissed"]
    resolution_note: str | None = Field(default=None, max_length=512)
    calories_per_100g: float | None = Field(default=None, ge=0, le=950)
    protein_g_per_100g: float | None = Field(default=None, ge=0, le=100)
    carbs_g_per_100g: float | None = Field(default=None, ge=0, le=100)
    fat_g_per_100g: float | None = Field(default=None, ge=0, le=100)
    fibre_g_per_100g: float | None = Field(default=None, ge=0, le=100)


class ModerateFoodRequest(BaseModel):
    decision: Literal["approve", "reject"]
    note: str | None = Field(default=None, max_length=512)


@admin_nutrition_router.get("/queue")
def nutrition_moderation_queue(
    _: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    report_rows = db.execute(
        select(FoodErrorReport, Food.canonical_name)
        .join(Food, FoodErrorReport.food_id == Food.id)
        .where(FoodErrorReport.status == "open")
        .order_by(desc(FoodErrorReport.created_at))
        .limit(100)
    ).all()
    pending_foods = db.scalars(
        select(Food)
        .options(selectinload(Food.nutrients))
        .where(Food.moderation_status == "pending", Food.is_active.is_(True))
        .order_by(Food.canonical_name.asc())
        .limit(100)
    ).all()

    open_reports = [
        {
            "id": rep.id,
            "food_id": rep.food_id,
            "canonical_name": food_name,
            "reporter_user_id": rep.reporter_user_id,
            "issue_type": rep.issue_type,
            "description": rep.description,
            "suggested_correction": rep.suggested_correction,
            "status": rep.status,
            "created_at": format_utc_iso(rep.created_at),
        }
        for rep, food_name in report_rows
    ]
    pending_items = [
        {
            "id": f.id,
            "canonical_name": f.canonical_name,
            "category": f.category,
            "nutrient_basis": f.nutrient_basis,
            "created_by_user_id": f.created_by_user_id,
            "moderation_status": f.moderation_status,
            "verified": bool(f.verified),
            "calories_per_100g": f.nutrients.calories_per_100g if f.nutrients else None,
            "protein_g_per_100g": f.nutrients.protein_g_per_100g if f.nutrients else None,
            "carbs_g_per_100g": f.nutrients.carbs_g_per_100g if f.nutrients else None,
            "fat_g_per_100g": f.nutrients.fat_g_per_100g if f.nutrients else None,
            "fibre_g_per_100g": f.nutrients.fibre_g_per_100g if f.nutrients else None,
        }
        for f in pending_foods
    ]
    return {
        "open_reports": open_reports,
        "pending_foods": pending_items,
        "counts": {
            "open_reports": len(open_reports),
            "pending_foods": len(pending_items),
        },
    }


@admin_nutrition_router.post("/reports/{report_id}/resolve")
def resolve_food_report(
    report_id: str,
    payload: ResolveFoodReportRequest,
    moderator: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    report = db.get(FoodErrorReport, report_id)
    if report is None:
        raise VitalAppError(
            status_code=404,
            error_code="report_not_found",
            title="Report Not Found",
            detail="Food error report not found.",
        )

    food = db.scalar(
        select(Food).options(selectinload(Food.nutrients)).where(Food.id == report.food_id)
    )
    if payload.action == "resolved_updated" and food is not None and food.nutrients is not None:
        n = food.nutrients
        new_p = payload.protein_g_per_100g if payload.protein_g_per_100g is not None else n.protein_g_per_100g
        new_c = payload.carbs_g_per_100g if payload.carbs_g_per_100g is not None else n.carbs_g_per_100g
        new_f = payload.fat_g_per_100g if payload.fat_g_per_100g is not None else n.fat_g_per_100g
        if new_p + new_c + new_f > 105.0:
            raise VitalAppError(
                status_code=422,
                error_code="invalid_macro_consistency",
                title="Invalid Macro Totals",
                detail="Updated protein, carbs, and fat per 100g cannot exceed 105g.",
            )
        if payload.calories_per_100g is not None:
            n.calories_per_100g = round(payload.calories_per_100g, 2)
        n.protein_g_per_100g = round(new_p, 2)
        n.carbs_g_per_100g = round(new_c, 2)
        n.fat_g_per_100g = round(new_f, 2)
        if payload.fibre_g_per_100g is not None:
            n.fibre_g_per_100g = round(payload.fibre_g_per_100g, 2)

    report.status = payload.action
    report.resolved_by = moderator.id
    report.resolution_note = payload.resolution_note
    report.updated_at = utcnow()
    record_audit(
        db,
        actor_user_id=moderator.id,
        action="ADMIN_FOOD_REPORT_RESOLVED",
        target_type="food_error_report",
        target_id=report.id,
        details={
            "food_id": report.food_id,
            "action": payload.action,
            "resolution_note": payload.resolution_note,
        },
    )
    db.commit()
    db.refresh(report)
    return {
        "id": report.id,
        "food_id": report.food_id,
        "status": report.status,
        "resolved_by": report.resolved_by,
        "resolution_note": report.resolution_note,
        "updated_at": format_utc_iso(report.updated_at),
    }


@admin_nutrition_router.post("/foods/{food_id}/moderate")
def moderate_custom_food(
    food_id: str,
    payload: ModerateFoodRequest,
    moderator: User = Depends(require_moderator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    food = db.get(Food, food_id)
    if food is None:
        raise VitalAppError(
            status_code=404,
            error_code="food_not_found",
            title="Food Not Found",
            detail="Food not found.",
        )

    approved = payload.decision == "approve"
    food.verified = approved
    food.moderation_status = "approved" if approved else "rejected"
    record_audit(
        db,
        actor_user_id=moderator.id,
        action="ADMIN_FOOD_MODERATED",
        target_type="food",
        target_id=food.id,
        details={
            "decision": payload.decision,
            "moderation_status": food.moderation_status,
            "note": payload.note,
        },
    )
    db.commit()
    return {
        "food_id": food.id,
        "canonical_name": food.canonical_name,
        "verified": food.verified,
        "moderation_status": food.moderation_status,
        "note": payload.note,
    }
