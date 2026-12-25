"""Phonetic/fuzzy food search and 24-nutrient food detail."""

from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import VitalAppError
from app.modules.nutrition.catalog import seed_food_catalog
from app.modules.nutrition.models import Food, FoodSource
from app.modules.nutrition.nutrient_specs import NUTRIENT_SPEC_BY_KEY
from app.modules.nutrition.offline_catalog import (
    build_offline_catalog,
    serialize_food_summary,
)
from app.modules.nutrition.seed_data.sources import TRACKED_24_NUTRIENT_KEYS
from app.modules.nutrition.text_matching import clean_food_text, score_food_candidate

__all__ = [
    "build_offline_catalog",
    "get_food_detail",
    "search_foods_ranked",
]

_CORE_5_ATTR_MAP: dict[str, str] = {
    "energy_kcal": "calories_per_100g",
    "protein_g": "protein_g_per_100g",
    "carbs_g": "carbs_g_per_100g",
    "fat_g": "fat_g_per_100g",
    "fibre_g": "fibre_g_per_100g",
}


def _matches_filters(
    food: Food, *, dietary_filter: str | None, jain_safe: bool, fasting_only: bool
) -> bool:
    tags = {str(t).strip().lower() for t in (food.dietary_tags or ())}
    if jain_safe and not ({"jain_safe", "jain"} & tags):
        return False
    if fasting_only and not ({"fasting_navratri", "fasting"} & tags or food.category == "fasting"):
        return False
    if dietary_filter:
        df = dietary_filter.strip().lower()
        if df in {"jain", "jain_safe"}:
            return bool({"jain_safe", "jain"} & tags)
        elif df == "eggitarian":
            return bool({"eggitarian", "vegetarian", "vegetarian_eggitarian"} & tags)
        elif df in {"fasting", "fasting_navratri"}:
            return bool({"fasting_navratri", "fasting"} & tags or food.category == "fasting")
        elif df in {"non_veg", "non_vegetarian"}:
            return bool({"non_veg", "non_vegetarian"} & tags)
        else:
            return df in tags
    return True


def _score_food(query_clean: str, food: Food) -> tuple[float, int, int]:
    canon_clean = clean_food_text(food.canonical_name)
    alias_cleans = [clean_food_text(a.alias_name) for a in food.aliases]
    candidates = [food.canonical_name, *(a.alias_name for a in food.aliases)]
    best = max(score_food_candidate(query_clean, cand) for cand in candidates)
    if len(query_clean) >= 3 and any(query_clean in c for c in [canon_clean, *alias_cleans]):
        best = max(best, 0.82)
    exact_canon = 1 if query_clean == canon_clean else 0
    exact_alias = 1 if query_clean in alias_cleans else 0
    return best, exact_canon, exact_alias


def _visibility_clause(viewer_user_id: str | None = None, *, allow_unapproved: bool = False):
    if allow_unapproved:
        return Food.moderation_status != "rejected"
    if viewer_user_id:
        return and_(
            Food.moderation_status != "rejected",
            or_(Food.moderation_status == "approved", Food.created_by_user_id == viewer_user_id),
        )
    return Food.moderation_status == "approved"


def search_foods_ranked(
    db: Session,
    query: str = "",
    *,
    dietary_filter: str | None = None,
    jain_safe: bool = False,
    fasting_only: bool = False,
    limit: int = 20,
    viewer_user_id: str | None = None,
) -> list[dict[str, Any]]:
    """Phonetic and fuzzy search over commercially licensed active foods."""
    seed_food_catalog(db)
    safe_limit = max(1, min(200, int(limit)))
    rows = db.execute(
        select(Food, FoodSource)
        .join(FoodSource, Food.source_id == FoodSource.id)
        .options(selectinload(Food.nutrients), selectinload(Food.aliases))
        .where(
            Food.is_active.is_(True),
            FoodSource.commercial_allowed.is_(True),
            _visibility_clause(viewer_user_id),
        )
    ).all()

    filtered = [
        (food, src)
        for food, src in rows
        if _matches_filters(
            food, dietary_filter=dietary_filter, jain_safe=jain_safe, fasting_only=fasting_only
        )
    ]

    q_clean = clean_food_text(query)
    if not q_clean:
        filtered.sort(
            key=lambda pair: (
                0 if pair[0].is_indian_dish else 1,
                0 if pair[0].verified else 1,
                pair[0].canonical_name.lower(),
            )
        )
        return [serialize_food_summary(f, s) for f, s in filtered[:safe_limit]]

    min_thresh = 0.56 if len(q_clean) <= 5 else 0.60
    scored: list[tuple[tuple[float, int, int, int, str], float, Food, FoodSource]] = []
    for food, src in filtered:
        score, exact_canon, exact_alias = _score_food(q_clean, food)
        if score >= min_thresh:
            sort_key = (
                -score,
                -exact_canon,
                -exact_alias,
                0 if food.is_indian_dish else 1,
                food.canonical_name.lower(),
            )
            scored.append((sort_key, score, food, src))

    scored.sort(key=lambda item: item[0])
    return [
        serialize_food_summary(f, s, match_score=round(sc, 3))
        for _, sc, f, s in scored[:safe_limit]
    ]


def _macro_or_micro_value(food: Food, key: str) -> float | None:
    n = food.nutrients
    if n is None:
        return None
    attr = _CORE_5_ATTR_MAP.get(key)
    if attr is not None:
        return float(getattr(n, attr))
    raw = (n.micronutrients_per_100g or {}).get(key)
    return float(raw) if raw is not None else None


def get_food_detail(
    db: Session,
    food_id: str,
    *,
    viewer_user_id: str | None = None,
    allow_unapproved: bool = False,
) -> dict[str, Any]:
    """Return full food detail with 24-nutrient availability map and source license provenance."""
    seed_food_catalog(db)
    row = db.execute(
        select(Food, FoodSource)
        .join(FoodSource, Food.source_id == FoodSource.id)
        .options(selectinload(Food.nutrients), selectinload(Food.aliases))
        .where(
            Food.id == food_id,
            Food.is_active.is_(True),
            FoodSource.commercial_allowed.is_(True),
            _visibility_clause(viewer_user_id, allow_unapproved=allow_unapproved),
        )
    ).first()
    if row is None:
        raise VitalAppError(
            status_code=404,
            error_code="food_not_found",
            title="Food Not Found",
            detail="Food not found.",
        )

    food, source = row
    avail_set = set(food.available_nutrients or ())
    nutrients_24: list[dict[str, Any]] = []
    nutrients_map: dict[str, float | None] = {}
    for key in TRACKED_24_NUTRIENT_KEYS:
        _, label, category, unit, _ = NUTRIENT_SPEC_BY_KEY[key]
        raw_val = _macro_or_micro_value(food, key)
        is_avail = (
            (key in avail_set)
            or (key in _CORE_5_ATTR_MAP and not avail_set)
            or (raw_val is not None)
        )
        val = round(float(raw_val), 3) if (is_avail and raw_val is not None) else None
        nutrients_map[key] = val
        nutrients_24.append(
            {
                "key": key,
                "label": label,
                "category": category,
                "unit": unit,
                "value_per_100g": val,
                "available": val is not None,
            }
        )

    payload = serialize_food_summary(food, source)
    payload["aliases"] = [
        {"alias_name": a.alias_name, "region_or_language": a.region_or_language}
        for a in food.aliases
    ]
    payload["servings"] = (
        food.serving_options if food.serving_options else {"serving": food.default_serving_g}
    )
    payload["source"] = {
        "code": source.code,
        "name": source.name,
        "license_type": source.license_type,
        "commercial_allowed": source.commercial_allowed,
        "attribution": source.attribution,
    }
    payload["nutrients_per_100g"] = nutrients_map
    payload["nutrients_24"] = nutrients_24
    return payload
