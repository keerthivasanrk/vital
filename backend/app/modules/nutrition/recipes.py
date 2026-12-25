"""Recipe CRUD, curated composite templates, and Save-Meal-as-Recipe workflows."""

from typing import Any

from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import VitalAppError
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User
from app.modules.nutrition.catalog import seed_food_catalog
from app.modules.nutrition.meal_serializer import load_owned_meal
from app.modules.nutrition.models import Food, Recipe, RecipeIngredient
from app.modules.nutrition.recipe_math import compute_recipe_totals
from app.modules.nutrition.recipe_serializer import matches_recipe_dietary_tag, serialize_recipe
from app.modules.nutrition.schemas import (
    RecipeCreateRequest,
    RecipeUpdateRequest,
    SaveMealAsRecipeRequest,
)

__all__ = [
    "create_recipe",
    "list_recipes",
    "save_meal_as_recipe",
    "serialize_recipe",
    "update_recipe",
]


def _uid(user: User | str) -> str:
    return user.id if isinstance(user, User) else user


def create_recipe(db: Session, user: User | str, payload: RecipeCreateRequest) -> Recipe:
    """Create a user recipe and deterministically compute macro/micronutrient totals."""
    user_id = _uid(user)
    require_health_consent(db, user_id)
    seed_food_catalog(db)
    recipe = Recipe(
        user_id=user_id,
        name=payload.name,
        servings=payload.servings,
        cooking_method=payload.cooking_method,
        cooking_richness=payload.cooking_richness,
        dietary_tags=list(payload.dietary_tags),
        prep_minutes=payload.prep_minutes,
        is_curated_template=False,
    )
    db.add(recipe)
    db.flush()

    ing_rows = [
        RecipeIngredient(
            recipe_id=recipe.id,
            food_id=item.food_id,
            weight_g=item.weight_g,
            is_raw_weight=item.is_raw_weight,
            cooking_method=item.cooking_method,
        )
        for item in payload.ingredients
    ]
    db.add_all(ing_rows)
    db.flush()

    recipe.nutrition_summary = compute_recipe_totals(
        db, ing_rows, payload.servings, payload.cooking_richness
    )
    db.commit()
    db.refresh(recipe)
    return recipe


def update_recipe(
    db: Session, user: User | str, recipe_id: str, payload: RecipeUpdateRequest
) -> Recipe:
    """Edit recipe ingredients or servings and recompute deterministic totals."""
    user_id = _uid(user)
    require_health_consent(db, user_id)
    recipe = db.scalar(
        select(Recipe).options(selectinload(Recipe.ingredients)).where(Recipe.id == recipe_id)
    )
    if not recipe or recipe.user_id != user_id:
        raise VitalAppError(
            status_code=404,
            error_code="recipe_not_found",
            title="Recipe Not Found",
            detail="Recipe not found.",
        )
    if payload.name is not None:
        recipe.name = payload.name
    if payload.servings is not None:
        recipe.servings = payload.servings
    if payload.cooking_method is not None:
        recipe.cooking_method = payload.cooking_method
    if payload.cooking_richness is not None:
        recipe.cooking_richness = payload.cooking_richness
    if payload.dietary_tags is not None:
        recipe.dietary_tags = list(payload.dietary_tags)
    if payload.prep_minutes is not None:
        recipe.prep_minutes = payload.prep_minutes

    if payload.ingredients is not None:
        for old in list(recipe.ingredients):
            db.delete(old)
        db.flush()
        for item in payload.ingredients:
            db.add(
                RecipeIngredient(
                    recipe_id=recipe.id,
                    food_id=item.food_id,
                    weight_g=item.weight_g,
                    is_raw_weight=item.is_raw_weight,
                    cooking_method=item.cooking_method,
                )
            )
        db.flush()

    db.refresh(recipe)
    recipe.nutrition_summary = compute_recipe_totals(
        db, recipe.ingredients, recipe.servings, recipe.cooking_richness
    )
    db.commit()
    db.refresh(recipe)
    return recipe


def list_recipes(
    db: Session,
    user: User | str,
    *,
    include_curated: bool = True,
    dietary_tag: str | None = None,
) -> list[dict[str, Any]]:
    """Return user recipes and optionally curated Indian composite templates."""
    user_id = _uid(user)
    if include_curated:
        seed_food_catalog(db)
    cond = (
        or_(Recipe.user_id == user_id, Recipe.is_curated_template.is_(True))
        if include_curated
        else (Recipe.user_id == user_id)
    )
    rows = db.scalars(
        select(Recipe)
        .options(selectinload(Recipe.ingredients))
        .where(cond)
        .order_by(Recipe.is_curated_template.asc(), desc(Recipe.updated_at))
    ).all()
    return [
        serialize_recipe(r)
        for r in rows
        if matches_recipe_dietary_tag(r, dietary_tag)
    ]


def save_meal_as_recipe(
    db: Session,
    user: User | str,
    meal_id: str,
    payload: SaveMealAsRecipeRequest | None = None,
) -> Recipe:
    """Convert an existing logged meal into a reusable Recipe with deterministic totals."""
    user_id = _uid(user)
    require_health_consent(db, user_id)
    seed_food_catalog(db)

    meal = load_owned_meal(db, user_id, meal_id)

    req = payload or SaveMealAsRecipeRequest()
    linked_items = [item for item in meal.items if item.food_id and db.get(Food, item.food_id)]
    if not linked_items:
        raise VitalAppError(
            status_code=422,
            error_code="meal_unlinked_foods",
            title="Cannot Save Meal as Recipe",
            detail="Meal items must link to catalog foods before saving as a recipe.",
        )

    servings = float(req.servings) if req.servings is not None else max(1.0, float(meal.shared_servings))
    richness = req.cooking_richness or meal.cooking_richness or "standard"
    name = (req.name or "").strip() or f"{meal.meal_type.title()} Recipe"

    recipe = Recipe(
        user_id=user_id,
        name=name,
        servings=servings,
        cooking_method=req.cooking_method,
        cooking_richness=richness,
        dietary_tags=list(req.dietary_tags),
        prep_minutes=req.prep_minutes,
        is_curated_template=False,
    )
    db.add(recipe)
    db.flush()

    ing_rows: list[RecipeIngredient] = []
    total_added_oil = 0.0
    for item in linked_items:
        ing_rows.append(
            RecipeIngredient(
                recipe_id=recipe.id,
                food_id=str(item.food_id),
                weight_g=round(float(item.quantity_g), 2),
                is_raw_weight=False,
                cooking_method=item.method_tag or "as_entered",
            )
        )
        total_added_oil += float(item.added_oil_g or 0.0)

    if total_added_oil > 0:
        oil_food = db.scalar(select(Food).where(Food.canonical_name == "Cooking Oil"))
        if oil_food is not None:
            ing_rows.append(
                RecipeIngredient(
                    recipe_id=recipe.id,
                    food_id=oil_food.id,
                    weight_g=round(total_added_oil, 2),
                    is_raw_weight=False,
                    cooking_method="as_entered",
                )
            )

    db.add_all(ing_rows)
    db.flush()
    recipe.nutrition_summary = compute_recipe_totals(db, ing_rows, servings, richness)
    db.commit()
    db.refresh(recipe)
    return recipe
