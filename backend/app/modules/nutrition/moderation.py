"""Custom user food submissions and food error reporting workflows."""

import re
from typing import Any, Final

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, new_uuid
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.nutrition.catalog import seed_food_catalog
from app.modules.nutrition.densities import get_density_for_food
from app.modules.nutrition.models import (
    Food,
    FoodAlias,
    FoodErrorReport,
    FoodNutrient,
    FoodSource,
)
from app.modules.nutrition.schemas import CustomFoodCreateRequest, FoodErrorReportRequest
from app.modules.nutrition.search import get_food_detail
from app.modules.nutrition.seed_data.sources import TRACKED_24_NUTRIENT_KEYS

_BARCODE_RE: Final[re.Pattern[str]] = re.compile(r"^[A-Za-z0-9]{8,18}$")
_BASE_5_KEYS: Final[tuple[str, ...]] = ("energy_kcal", "protein_g", "carbs_g", "fibre_g", "fat_g")


def _validate_macro_consistency(payload: CustomFoodCreateRequest) -> None:
    macro_sum = payload.protein_g_per_100g + payload.carbs_g_per_100g + payload.fat_g_per_100g
    if macro_sum > 105.0:
        raise VitalAppError(
            status_code=422,
            error_code="invalid_macro_consistency",
            title="Invalid Macro Totals",
            detail="Sum of protein, carbs, and fat per 100g cannot exceed 105g.",
        )
    expected_kcal = (
        payload.protein_g_per_100g * 4.0
        + payload.carbs_g_per_100g * 4.0
        + payload.fat_g_per_100g * 9.0
    )
    if payload.calories_per_100g > 20.0 or expected_kcal > 20.0:
        tol = max(60.0, 0.35 * max(payload.calories_per_100g, expected_kcal))
        if abs(payload.calories_per_100g - expected_kcal) > tol:
            raise VitalAppError(
                status_code=422,
                error_code="invalid_macro_consistency",
                title="Calorie Macro Mismatch",
                detail=(
                    f"Calories ({payload.calories_per_100g} kcal) conflict with macro energy "
                    f"({round(expected_kcal, 1)} kcal)."
                ),
            )


def submit_custom_food(
    db: Session, user: User, payload: CustomFoodCreateRequest
) -> dict[str, Any]:
    """Create a pending custom food visible only to creator and moderators until approved."""
    require_health_consent(db, user.id)
    seed_food_catalog(db)
    _validate_macro_consistency(payload)

    clean_barcode = payload.barcode.strip() if payload.barcode else None
    if clean_barcode:
        if not _BARCODE_RE.match(clean_barcode):
            raise VitalAppError(
                status_code=422,
                error_code="invalid_barcode",
                title="Invalid Barcode",
                detail="Barcode must be 8 to 18 alphanumeric characters.",
            )
        if db.scalar(select(Food.id).where(Food.barcode == clean_barcode)):
            raise VitalAppError(
                status_code=409,
                error_code="barcode_already_exists",
                title="Duplicate Barcode",
                detail="A catalog food with this barcode already exists.",
            )

    src = db.scalar(select(FoodSource).where(FoodSource.code == "VITAL_CURATED_IN"))
    if src is None:
        raise VitalAppError(
            status_code=500,
            error_code="missing_curated_source",
            title="Catalog Source Missing",
            detail="VITAL_CURATED_IN food source is not initialized.",
        )

    clean_name = payload.canonical_name.strip()
    clean_cat = payload.category.strip().lower()
    resolved_density = (
        float(payload.density_g_per_ml)
        if payload.density_g_per_ml is not None
        else get_density_for_food(clean_name, clean_cat)
    )
    valid_micros = {
        k: round(float(v), 3)
        for k, v in payload.micronutrients_per_100g.items()
        if k in TRACKED_24_NUTRIENT_KEYS and k not in _BASE_5_KEYS and v is not None and v >= 0
    }
    avail = [*_BASE_5_KEYS, *(k for k in TRACKED_24_NUTRIENT_KEYS if k in valid_micros)]
    servings = (
        dict(payload.serving_options)
        if payload.serving_options
        else {"serving": round(float(payload.default_serving_g), 1)}
    )

    food = Food(
        id=new_uuid(),
        source_id=src.id,
        canonical_name=clean_name,
        category=clean_cat,
        barcode=clean_barcode,
        is_indian_dish=bool(payload.is_indian_dish),
        default_serving_g=round(float(payload.default_serving_g), 1),
        density_g_per_ml=round(resolved_density, 3),
        dietary_tags=[t.strip().lower() for t in payload.dietary_tags if t.strip()],
        allergens=[a.strip().lower() for a in payload.allergens if a.strip()],
        available_nutrients=avail,
        serving_options=servings,
        nutrient_basis=payload.nutrient_basis,
        is_active=True,
        verified=False,
        moderation_status="pending",
        created_by_user_id=user.id,
    )
    db.add(food)
    db.flush()
    db.add(
        FoodNutrient(
            food_id=food.id,
            calories_per_100g=round(payload.calories_per_100g, 2),
            protein_g_per_100g=round(payload.protein_g_per_100g, 2),
            carbs_g_per_100g=round(payload.carbs_g_per_100g, 2),
            fat_g_per_100g=round(payload.fat_g_per_100g, 2),
            fibre_g_per_100g=round(payload.fibre_g_per_100g, 2),
            micronutrients_per_100g=valid_micros,
        )
    )
    for alias in dict.fromkeys(a.strip() for a in payload.aliases if a.strip()):
        db.add(FoodAlias(food_id=food.id, alias_name=alias))

    record_audit(
        db,
        actor_user_id=user.id,
        action="CUSTOM_FOOD_SUBMITTED",
        target_type="food",
        target_id=food.id,
        details={"canonical_name": food.canonical_name, "moderation_status": "pending"},
    )
    db.commit()
    return get_food_detail(db, food.id, viewer_user_id=user.id)


def submit_food_error_report(
    db: Session, user: User, food_id: str, payload: FoodErrorReportRequest
) -> dict[str, Any]:
    """Queue an accuracy/tag correction report for an existing accessible catalog food."""
    require_health_consent(db, user.id)
    seed_food_catalog(db)

    food = db.scalar(
        select(Food)
        .join(FoodSource, Food.source_id == FoodSource.id)
        .where(
            Food.id == food_id,
            Food.is_active.is_(True),
            FoodSource.commercial_allowed.is_(True),
            and_(
                Food.moderation_status != "rejected",
                or_(Food.moderation_status == "approved", Food.created_by_user_id == user.id),
            ),
        )
    )
    if food is None:
        raise VitalAppError(
            status_code=404,
            error_code="food_not_found",
            title="Food Not Found",
            detail="Food not found.",
        )

    report = FoodErrorReport(
        food_id=food.id,
        reporter_user_id=user.id,
        issue_type=payload.issue_type.strip(),
        description=payload.description.strip(),
        suggested_correction=dict(payload.suggested_correction),
        status="open",
    )
    db.add(report)
    db.flush()
    record_audit(
        db,
        actor_user_id=user.id,
        action="FOOD_ERROR_REPORT_SUBMITTED",
        target_type="food_error_report",
        target_id=report.id,
        details={"food_id": food.id, "issue_type": report.issue_type},
    )
    db.commit()
    db.refresh(report)
    return {
        "id": report.id,
        "food_id": report.food_id,
        "canonical_name": food.canonical_name,
        "reporter_user_id": report.reporter_user_id,
        "issue_type": report.issue_type,
        "description": report.description,
        "suggested_correction": report.suggested_correction,
        "status": report.status,
        "created_at": format_utc_iso(report.created_at),
    }
