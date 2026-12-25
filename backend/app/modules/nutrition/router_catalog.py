"""Catalog, food detail, offline sync, bowl estimation, and utensil routes for Nutrition."""

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user, get_optional_current_user
from app.modules.identity.models import User
from app.modules.nutrition import service
from app.modules.nutrition.schemas import BowlEstimateRequest, UtensilUpsertRequest

catalog_router = APIRouter()


@catalog_router.get("/foods/search")
def search_foods(
    q: str = Query(default="", max_length=100),
    dietary_tag: str | None = Query(default=None, max_length=40),
    jain_only: bool = Query(default=False),
    fasting_ok: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=200),
    viewer: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return {
        "items": service.search_foods(
            db,
            q,
            limit=limit,
            dietary_tag=dietary_tag,
            jain_only=jain_only,
            fasting_ok=fasting_ok,
            viewer_user_id=viewer.id if viewer else None,
        )
    }


@catalog_router.get("/offline-catalog")
def offline_catalog(
    viewer: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.build_offline_catalog(db, viewer_user_id=viewer.id if viewer else None)


@catalog_router.get("/foods/{food_id}")
def food_detail(
    food_id: str,
    viewer: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.get_food_detail(
        db,
        food_id,
        viewer_user_id=viewer.id if viewer else None,
        allow_unapproved=bool(viewer and viewer.role in {"admin", "moderator"}),
    )


@catalog_router.post("/bowl-estimate")
def bowl_estimate(
    payload: BowlEstimateRequest, db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.estimate_bowl_for_food(db, payload)


@catalog_router.get("/utensils")
def get_utensils(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_user_utensils(db, user.id)


@catalog_router.put("/utensils")
def update_utensils(
    payload: UtensilUpsertRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.upsert_user_utensils(db, user.id, payload.presets)
