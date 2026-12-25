"""Food source licences, cooking yield factors, and typed seed catalog structures."""

from dataclasses import dataclass
from typing import Final, NamedTuple

TRACKED_24_NUTRIENT_KEYS: Final[tuple[str, ...]] = (
    "energy_kcal",
    "protein_g",
    "carbs_g",
    "sugar_g",
    "added_sugar_g",
    "fibre_g",
    "fat_g",
    "saturated_fat_g",
    "mufa_g",
    "pufa_g",
    "sodium_mg",
    "potassium_mg",
    "calcium_mg",
    "iron_mg",
    "magnesium_mg",
    "zinc_mg",
    "vitamin_a_mcg",
    "vitamin_b12_mcg",
    "vitamin_c_mg",
    "vitamin_d_mcg",
    "vitamin_e_mg",
    "vitamin_k_mcg",
    "folate_mcg",
    "omega3_g",
)

LEGACY_PHASE0_FOOD_NAMES: Final[tuple[str, ...]] = (
    "Cooked White Rice",
    "Sambar",
    "Potato Fry",
    "Curd (Dahi)",
    "Papad (Roasted)",
    "Chicken Breast (Cooked)",
    "Whole Egg (Boiled)",
    "Paneer",
    "Dal Tadka",
    "Whole Wheat Roti",
    "Rolled Oats",
    "Carrot",
    "Cooking Oil",
    "Soy Sauce",
    "Banana",
)


@dataclass(frozen=True, slots=True)
class FoodSourceSpec:
    """Licensed nutrition dataset source specification."""

    code: str
    name: str
    license_type: str
    commercial_allowed: bool
    attribution: str | None = None


@dataclass(frozen=True, slots=True)
class YieldFactorSpec:
    """Raw-to-cooked cooking yield factor specification."""

    ingredient_category: str
    cooking_method: str
    raw_to_cooked_ratio: float
    added_oil_factor_per_100g: float = 0.0


@dataclass(frozen=True, slots=True)
class SeedFoodSpec:
    """Canonical food catalog item with honest 24-nutrient provenance."""

    canonical_name: str
    category: str
    source_code: str
    is_indian_dish: bool
    default_serving_g: float
    density_g_per_ml: float
    nutrient_basis: str
    dietary_tags: tuple[str, ...]
    allergens: tuple[str, ...]
    calories_per_100g: float
    protein_g_per_100g: float
    carbs_g_per_100g: float
    fat_g_per_100g: float
    fibre_g_per_100g: float
    micronutrients_per_100g: dict[str, float]
    available_nutrients: tuple[str, ...]
    aliases: tuple[str, ...]
    serving_options: dict[str, float]
    barcode: str | None = None
    verified: bool = True


@dataclass(frozen=True, slots=True)
class SeedRecipeIngredientSpec:
    """Expandable ingredient reference inside a curated composite dish."""

    food_name: str
    weight_g: float
    unit: str
    quantity: float
    is_raw_weight: bool = False
    cooking_method: str = "as_entered"


@dataclass(frozen=True, slots=True)
class SeedRecipeSpec:
    """Curated regional Indian composite recipe specification."""

    key: str
    name: str
    servings: float
    cooking_method: str
    cooking_richness: str
    dietary_tags: tuple[str, ...]
    prep_minutes: int
    estimated_cost_inr: int
    meal_slots: tuple[str, ...]
    ingredients: tuple[SeedRecipeIngredientSpec, ...]


class FoodSeedRow(NamedTuple):
    """Compact immutable row converted to SeedFoodSpec with derived nutrient coverage."""

    canonical_name: str
    category: str
    source_code: str
    is_indian_dish: bool
    default_serving_g: float
    density_g_per_ml: float
    nutrient_basis: str
    dietary_tags: tuple[str, ...]
    allergens: tuple[str, ...]
    macros: tuple[float, float, float, float, float]
    micros: dict[str, float]
    aliases: tuple[str, ...]
    servings: dict[str, float] | None = None
    barcode: str | None = None


CANONICAL_FOOD_SOURCES: Final[tuple[FoodSourceSpec, ...]] = (
    FoodSourceSpec(
        code="INDB",
        name="Indian Nutrient Databank (Anuvaad / University of Edinburgh)",
        license_type="CC_BY_4_0",
        commercial_allowed=True,
        attribution="Indian Nutrient Databank (INDB), Anuvaad & University of Edinburgh (CC BY 4.0).",
    ),
    FoodSourceSpec(
        code="USDA_FDC",
        name="USDA FoodData Central",
        license_type="CC0_PUBLIC_DOMAIN",
        commercial_allowed=True,
        attribution="U.S. Department of Agriculture, Agricultural Research Service (CC0).",
    ),
    FoodSourceSpec(
        code="OPEN_FOOD_FACTS",
        name="Open Food Facts",
        license_type="ODBL_DBCL",
        commercial_allowed=True,
        attribution="Contains data from Open Food Facts, available under the Open Database License (ODbL).",
    ),
    FoodSourceSpec(
        code="VITAL_CURATED_IN",
        name="VITAL Curated Indian Home & Regional Foods",
        license_type="PROPRIETARY_INTERNAL",
        commercial_allowed=True,
        attribution="VITAL Curated Indian Home & Household Nutrition Reference.",
    ),
    FoodSourceSpec(
        code="IFCT_2017",
        name="Indian Food Composition Tables (NIN/ICMR)",
        license_type="COMMERCIAL_PERMISSION_REQUIRED",
        commercial_allowed=False,
        attribution="ICMR-National Institute of Nutrition (disabled pending written commercial license).",
    ),
)

CANONICAL_YIELD_FACTORS: Final[tuple[YieldFactorSpec, ...]] = (
    YieldFactorSpec(ingredient_category="grains", cooking_method="boiled", raw_to_cooked_ratio=2.8),
    YieldFactorSpec(ingredient_category="legumes", cooking_method="boiled", raw_to_cooked_ratio=2.4),
    YieldFactorSpec(ingredient_category="poultry", cooking_method="pan_cooked", raw_to_cooked_ratio=0.75),
    YieldFactorSpec(ingredient_category="vegetables", cooking_method="pan_cooked", raw_to_cooked_ratio=0.85),
    YieldFactorSpec(ingredient_category="seafood", cooking_method="pan_cooked", raw_to_cooked_ratio=0.78),
    YieldFactorSpec(ingredient_category="vegetables", cooking_method="steamed", raw_to_cooked_ratio=0.92),
)


def expand_seed_rows(rows: tuple[FoodSeedRow, ...]) -> tuple[SeedFoodSpec, ...]:
    """Convert compact seed rows into SeedFoodSpec items with honest available_nutrients."""
    specs: list[SeedFoodSpec] = []
    base_measured = ("energy_kcal", "protein_g", "carbs_g", "fibre_g", "fat_g")
    for row in rows:
        kcal, prot, carbs, fat, fib = row.macros
        measured_extra = tuple(
            key for key in TRACKED_24_NUTRIENT_KEYS if key in row.micros and key not in base_measured
        )
        specs.append(
            SeedFoodSpec(
                canonical_name=row.canonical_name,
                category=row.category,
                source_code=row.source_code,
                is_indian_dish=row.is_indian_dish,
                default_serving_g=row.default_serving_g,
                density_g_per_ml=row.density_g_per_ml,
                nutrient_basis=row.nutrient_basis,
                dietary_tags=row.dietary_tags,
                allergens=row.allergens,
                calories_per_100g=kcal,
                protein_g_per_100g=prot,
                carbs_g_per_100g=carbs,
                fat_g_per_100g=fat,
                fibre_g_per_100g=fib,
                micronutrients_per_100g=dict(row.micros),
                available_nutrients=(*base_measured, *measured_extra),
                aliases=row.aliases,
                serving_options=dict(row.servings) if row.servings else {"serving": row.default_serving_g},
                barcode=row.barcode,
                verified=True,
            )
        )
    return tuple(specs)
