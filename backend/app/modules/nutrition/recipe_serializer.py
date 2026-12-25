"""Recipe dietary tag matching and API serialization helpers."""

from typing import Any

from app.core.database import format_utc_iso
from app.modules.nutrition.models import Recipe


def matches_recipe_dietary_tag(recipe: Recipe, dietary_tag: str | None) -> bool:
    """Return True when recipe satisfies an optional dietary tag filter."""
    if not dietary_tag:
        return True
    df = dietary_tag.strip().lower()
    tags = {str(t).strip().lower() for t in (recipe.dietary_tags or ())}
    if df in {"jain", "jain_safe"}:
        return bool({"jain", "jain_safe"} & tags)
    if df in {"non_veg", "non_vegetarian"}:
        return bool({"non_veg", "non_vegetarian"} & tags)
    if df == "eggitarian":
        return bool({"eggitarian", "vegetarian", "vegetarian_eggitarian"} & tags)
    return df in tags


def serialize_recipe(recipe: Recipe) -> dict[str, Any]:
    """Serialize a Recipe ORM instance into an API-ready dictionary."""
    return {
        "id": recipe.id,
        "user_id": recipe.user_id,
        "name": recipe.name,
        "servings": recipe.servings,
        "cooking_method": recipe.cooking_method,
        "cooking_richness": recipe.cooking_richness,
        "dietary_tags": list(recipe.dietary_tags or ()),
        "prep_minutes": recipe.prep_minutes,
        "is_curated_template": bool(recipe.is_curated_template),
        "nutrition_summary": recipe.nutrition_summary,
        "ingredients": [
            {
                "id": ing.id,
                "food_id": ing.food_id,
                "weight_g": ing.weight_g,
                "is_raw_weight": ing.is_raw_weight,
                "cooking_method": ing.cooking_method,
            }
            for ing in recipe.ingredients
        ],
        "updated_at": format_utc_iso(recipe.updated_at),
    }
