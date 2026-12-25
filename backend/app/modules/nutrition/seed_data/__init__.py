"""Merged curated multi-source nutrition seed catalog (>=120 unique foods) and recipes."""

from typing import Final

from app.modules.nutrition.seed_data.composite_recipes import ALL_COMPOSITE_RECIPES
from app.modules.nutrition.seed_data.grains_dals import GRAINS_DALS_FOODS
from app.modules.nutrition.seed_data.produce_extras import PRODUCE_EXTRAS_FOODS
from app.modules.nutrition.seed_data.protein_dairy import PROTEIN_DAIRY_FOODS
from app.modules.nutrition.seed_data.sources import (
    CANONICAL_FOOD_SOURCES,
    CANONICAL_YIELD_FACTORS,
    LEGACY_PHASE0_FOOD_NAMES,
    TRACKED_24_NUTRIENT_KEYS,
    FoodSourceSpec,
    SeedFoodSpec,
    SeedRecipeIngredientSpec,
    SeedRecipeSpec,
    YieldFactorSpec,
)

ALL_SEED_FOODS: Final[tuple[SeedFoodSpec, ...]] = (
    *GRAINS_DALS_FOODS,
    *PROTEIN_DAIRY_FOODS,
    *PRODUCE_EXTRAS_FOODS,
)

FOOD_SOURCE_BY_CODE: Final[dict[str, FoodSourceSpec]] = {
    src.code: src for src in CANONICAL_FOOD_SOURCES
}

SEED_FOOD_BY_NAME: Final[dict[str, SeedFoodSpec]] = {
    item.canonical_name: item for item in ALL_SEED_FOODS
}

__all__ = [
    "ALL_COMPOSITE_RECIPES",
    "ALL_SEED_FOODS",
    "CANONICAL_FOOD_SOURCES",
    "CANONICAL_YIELD_FACTORS",
    "FOOD_SOURCE_BY_CODE",
    "LEGACY_PHASE0_FOOD_NAMES",
    "SEED_FOOD_BY_NAME",
    "TRACKED_24_NUTRIENT_KEYS",
    "FoodSourceSpec",
    "SeedFoodSpec",
    "SeedRecipeIngredientSpec",
    "SeedRecipeSpec",
    "YieldFactorSpec",
]
