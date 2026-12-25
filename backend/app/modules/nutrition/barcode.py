"""Barcode lookup (local verified catalog + Open Food Facts v2 ODbL)."""

import re
from collections.abc import Mapping
from typing import Any, Final

import httpx
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import new_uuid
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.modules.nutrition.catalog import seed_food_catalog
from app.modules.nutrition.ingestion import (
    IngestionFormatError,
    NormalizedFoodRecord,
    normalize_food_record,
)
from app.modules.nutrition.label_ocr import parse_nutrition_label_ocr
from app.modules.nutrition.models import Food, FoodAlias, FoodNutrient, FoodSource
from app.modules.nutrition.search import get_food_detail

__all__ = ["OFF_ATTRIBUTION", "lookup_barcode", "parse_nutrition_label_ocr"]

OFF_ATTRIBUTION: Final[str] = (
    "Contains data from Open Food Facts, available under the Open Database License (ODbL)."
)
_BARCODE_RE: Final[re.Pattern[str]] = re.compile(r"^[A-Za-z0-9]{8,18}$")


def _fetch_off_product(code: str, user_agent: str) -> dict[str, Any]:
    """Fetch product metadata from Open Food Facts API v2 with mandatory custom User-Agent."""
    url = f"https://world.openfoodfacts.org/api/v2/product/{code}.json"
    try:
        resp = httpx.get(url, headers={"User-Agent": user_agent}, timeout=4.0)
        resp.raise_for_status()
        data = resp.json()
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise VitalAppError(
                status_code=404, error_code="food_barcode_not_found",
                title="Food Not Found", detail="Barcode not found in Open Food Facts.",
            ) from exc
        raise VitalAppError(
            status_code=502, error_code="open_food_facts_unavailable",
            title="Barcode Lookup Failed", detail=f"Open Food Facts returned HTTP {exc.response.status_code}.",
        ) from exc
    except (httpx.HTTPError, ValueError) as exc:
        raise VitalAppError(
            status_code=502, error_code="open_food_facts_unavailable",
            title="Barcode Lookup Failed", detail="Unable to reach Open Food Facts right now.",
        ) from exc
    if not isinstance(data, dict):
        raise VitalAppError(
            status_code=502, error_code="open_food_facts_invalid",
            title="Barcode Lookup Failed", detail="Malformed Open Food Facts response.",
        )
    return data


def _normalize_off_product(payload: dict[str, Any], code: str) -> NormalizedFoodRecord:
    if payload.get("status") != 1 or not isinstance(payload.get("product"), Mapping):
        raise VitalAppError(
            status_code=404, error_code="food_barcode_not_found",
            title="Food Not Found", detail="Barcode product not found in Open Food Facts.",
        )
    product = dict(payload["product"])
    name = str(product.get("product_name") or product.get("product_name_en") or product.get("generic_name") or "").strip()
    nutriments = product.get("nutriments")
    if not name or not isinstance(nutriments, Mapping):
        raise VitalAppError(
            status_code=422, error_code="invalid_off_nutrients",
            title="Incomplete Product Data", detail="Open Food Facts product lacks a valid name or nutrition panel.",
        )
    has_macro_key = any(nutriments.get(k) is not None for k in ("energy-kcal_100g", "proteins_100g", "carbohydrates_100g", "fat_100g"))
    if not has_macro_key:
        raise VitalAppError(
            status_code=422, error_code="invalid_off_nutrients",
            title="Incomplete Product Data", detail="Open Food Facts product lacks per-100g macronutrient values.",
        )
    product["canonical_name"] = name
    product["code"] = code
    if product.get("serving_quantity") and not product.get("default_serving_g"):
        product["default_serving_g"] = product["serving_quantity"]
    try:
        rec = normalize_food_record(product, "OPEN_FOOD_FACTS")
    except IngestionFormatError as exc:
        raise VitalAppError(
            status_code=422, error_code="invalid_off_nutrients",
            title="Incomplete Product Data", detail=str(exc),
        ) from exc

    macro_sum = rec.protein_g_per_100g + rec.carbs_g_per_100g + rec.fat_g_per_100g
    macros = (rec.calories_per_100g, rec.protein_g_per_100g, rec.carbs_g_per_100g, rec.fat_g_per_100g, rec.fibre_g_per_100g)
    if min(macros) < 0 or rec.calories_per_100g > 950.0 or macro_sum > 105.0:
        raise VitalAppError(
            status_code=422, error_code="invalid_off_nutrients",
            title="Invalid Nutrition Values", detail="Open Food Facts product contains invalid per-100g macronutrients.",
        )
    return rec


def _upsert_off_source(db: Session) -> FoodSource:
    src = db.scalar(select(FoodSource).where(FoodSource.code == "OPEN_FOOD_FACTS"))
    if src is None:
        src = FoodSource(
            id=new_uuid(), code="OPEN_FOOD_FACTS", name="Open Food Facts",
            license_type="ODBL_DBCL", commercial_allowed=True, attribution=OFF_ATTRIBUTION,
        )
        db.add(src)
        db.flush()
        return src
    src.license_type = "ODBL_DBCL"
    src.commercial_allowed = True
    src.attribution = OFF_ATTRIBUTION
    db.flush()
    return src


def lookup_barcode(db: Session, code: str, *, viewer_user_id: str | None = None) -> dict[str, Any]:
    """Lookup barcode in verified local catalog first, falling back to Open Food Facts when enabled."""
    clean_code = code.strip()
    if not _BARCODE_RE.match(clean_code):
        raise VitalAppError(
            status_code=422, error_code="invalid_barcode",
            title="Invalid Barcode", detail="Barcode must be 8 to 18 alphanumeric characters.",
        )

    seed_food_catalog(db)
    vis = (
        and_(Food.moderation_status != "rejected", or_(Food.moderation_status == "approved", Food.created_by_user_id == viewer_user_id))
        if viewer_user_id
        else (Food.moderation_status == "approved")
    )
    local = db.execute(
        select(Food, FoodSource)
        .join(FoodSource, Food.source_id == FoodSource.id)
        .where(Food.barcode == clean_code, Food.is_active.is_(True), FoodSource.commercial_allowed.is_(True), vis)
    ).first()
    if local is not None:
        food, src = local
        detail = get_food_detail(db, food.id, viewer_user_id=viewer_user_id)
        detail["source_attribution"] = src.attribution or detail.get("source_attribution")
        detail["cached"] = True
        return detail

    if not is_enabled(db, "open_food_facts_lookup", default=False):
        raise VitalAppError(
            status_code=404, error_code="food_barcode_not_found",
            title="Food Not Found", detail="Barcode not found in local verified catalog.",
        )

    rec = _normalize_off_product(_fetch_off_product(clean_code, get_settings().off_user_agent), clean_code)
    off_src = _upsert_off_source(db)
    food = Food(
        id=new_uuid(), source_id=off_src.id, canonical_name=rec.canonical_name, category=rec.category,
        barcode=clean_code, is_indian_dish=False, default_serving_g=rec.default_serving_g,
        density_g_per_ml=rec.density_g_per_ml, dietary_tags=list(rec.dietary_tags),
        allergens=list(rec.allergens), available_nutrients=list(rec.available_nutrients),
        serving_options={"serving": rec.default_serving_g}, nutrient_basis=rec.nutrient_basis,
        verified=True, moderation_status="approved", is_active=True,
    )
    db.add(food)
    db.flush()
    db.add(
        FoodNutrient(
            food_id=food.id, calories_per_100g=rec.calories_per_100g, protein_g_per_100g=rec.protein_g_per_100g,
            carbs_g_per_100g=rec.carbs_g_per_100g, fat_g_per_100g=rec.fat_g_per_100g,
            fibre_g_per_100g=rec.fibre_g_per_100g, micronutrients_per_100g=dict(rec.micronutrients_per_100g),
        )
    )
    for alias in rec.aliases:
        db.add(FoodAlias(food_id=food.id, alias_name=alias))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(select(Food).where(Food.barcode == clean_code))
        if existing is None:
            raise
        detail = get_food_detail(db, existing.id, viewer_user_id=viewer_user_id)
        detail["source_attribution"] = OFF_ATTRIBUTION
        detail["cached"] = True
        return detail

    detail = get_food_detail(db, food.id, viewer_user_id=viewer_user_id)
    detail["source_attribution"] = OFF_ATTRIBUTION
    detail["cached"] = False
    return detail
