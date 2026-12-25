"""FAO/INFOODS v2.0 food density constants, household utensils, and unit-to-gram resolution."""

from collections.abc import Mapping
from typing import Final

DENSITY_SOURCE_ATTRIBUTION: Final[str] = "FAO/INFOODS Density Database Version 2.0"
DEFAULT_FOOD_DENSITY_G_PER_ML: Final[float] = 0.95

FOOD_DENSITY_BY_CATEGORY: Final[dict[str, float]] = {
    "grains": 0.70,
    "legumes": 0.82,
    "dairy": 1.03,
    "fats": 0.92,
    "vegetables": 0.72,
    "fruits": 0.85,
    "poultry": 0.98,
    "meat": 0.98,
    "seafood": 0.98,
    "eggs": 1.01,
    "beverages": 1.01,
    "snacks": 0.55,
    "nuts_seeds": 0.62,
    "condiments": 1.10,
    "fasting": 0.78,
    "supplements": 1.00,
    "composite": 0.88,
}

FOOD_DENSITY_OVERRIDES: Final[dict[str, float]] = {
    "cooked white rice": 0.70, "cooked brown rice": 0.72, "steamed rice": 0.70,
    "basmati rice": 0.70, "jeera rice": 0.72, "rice": 0.70,
    "dry dal": 0.75, "dry lentils": 0.75, "dry legumes": 0.75,
    "raw toor dal": 0.75, "raw moong dal": 0.75,
    "cooked dal": 0.82, "dal tadka": 0.82, "toor dal": 0.82, "moong dal": 0.82,
    "masoor dal": 0.82, "chana dal": 0.82, "sambar": 0.82, "rajma": 0.82,
    "rajma masala": 0.82, "chole": 0.82, "khichdi": 0.84,
    "whole milk": 1.03, "toned milk": 1.03, "skim milk": 1.035, "milk": 1.03,
    "buttermilk": 1.022, "chaas": 1.022,
    "curd (dahi)": 1.04, "curd": 1.04, "dahi": 1.04, "yogurt": 1.04,
    "greek yogurt": 1.05, "lassi": 1.04, "paneer": 1.02,
    "cooking oil": 0.92, "mustard oil": 0.92, "coconut oil": 0.92,
    "sunflower oil": 0.92, "olive oil": 0.915, "ghee": 0.91, "desi ghee": 0.91, "butter": 0.91,
    "sabzi": 0.72, "potato fry": 0.72, "mixed vegetable sabzi": 0.72,
    "bhindi masala": 0.68, "palak sabzi": 0.75,
    "rolled oats": 0.45, "cooked oats": 0.85, "poha": 0.62, "upma": 0.78,
    "soy sauce": 1.15, "honey": 1.42, "peanut butter": 1.04, "banana": 0.94,
}

HOUSEHOLD_UTENSIL_PRESETS: Final[dict[str, float]] = {
    "small_katori": 120.0,
    "medium_bowl": 220.0,
    "large_bowl": 350.0,
    "cup": 240.0,
    "glass": 250.0,
    "tbsp": 15.0,
    "tsp": 5.0,
    "standard_plate_portion": 250.0,
}

UTENSIL_UNIT_ALIASES: Final[dict[str, str]] = {
    "katori": "small_katori", "katoris": "small_katori",
    "small_katori": "small_katori", "small_katoris": "small_katori",
    "bowl": "medium_bowl", "bowls": "medium_bowl",
    "medium_bowl": "medium_bowl", "medium_bowls": "medium_bowl",
    "large_bowl": "large_bowl", "large_bowls": "large_bowl",
    "cup": "cup", "cups": "cup", "glass": "glass", "glasses": "glass",
    "tbsp": "tbsp", "tbsps": "tbsp", "tablespoon": "tbsp", "tablespoons": "tbsp",
    "tsp": "tsp", "tsps": "tsp", "teaspoon": "tsp", "teaspoons": "tsp",
    "plate": "standard_plate_portion", "plates": "standard_plate_portion",
    "standard_plate_portion": "standard_plate_portion",
}

PIECE_WEIGHT_PRESETS_G: Final[dict[str, float]] = {
    "roti": 40.0,
    "idli": 40.0,
    "egg": 50.0,
    "dosa": 85.0,
    "slice": 30.0,
    "banana": 118.0,
    "scoop": 30.0,
}

PIECE_UNIT_ALIASES: Final[dict[str, str]] = {
    "roti": "roti", "rotis": "roti", "chapati": "roti", "chapatis": "roti",
    "phulka": "roti", "phulkas": "roti", "idli": "idli", "idlis": "idli",
    "egg": "egg", "eggs": "egg", "anda": "egg", "andas": "egg",
    "dosa": "dosa", "dosas": "dosa", "slice": "slice", "slices": "slice",
    "banana": "banana", "bananas": "banana", "scoop": "scoop", "scoops": "scoop",
}

_MASS_UNITS_G: Final[dict[str, float]] = {
    "g": 1.0, "gm": 1.0, "gms": 1.0, "gram": 1.0, "grams": 1.0,
    "kg": 1000.0, "kilogram": 1000.0, "kilograms": 1000.0,
}
_VOLUME_UNITS_ML: Final[dict[str, float]] = {
    "ml": 1.0, "milliliter": 1.0, "milliliters": 1.0, "millilitre": 1.0, "millilitres": 1.0,
    "l": 1000.0, "liter": 1000.0, "liters": 1000.0, "litre": 1000.0, "litres": 1000.0,
}
_GENERIC_PIECE_UNITS: Final[frozenset[str]] = frozenset(
    {"piece", "pieces", "pc", "pcs", "unit", "units", "serving", "servings", "portion", "portions", "each", "whole"}
)


class NutritionUnitError(ValueError):
    """Typed domain error raised when resolving invalid quantities or unknown units."""

    def __init__(self, unit: str, reason: str) -> None:
        self.unit = unit
        self.reason = reason
        super().__init__(f"Invalid nutrition unit '{unit}': {reason}")


def _normalize_token(raw: str) -> str:
    return "_".join(raw.strip().lower().replace("-", " ").split())


def get_density_for_food(food_name: str, category: str = "composite") -> float:
    """Resolve FAO/INFOODS v2.0 food density (g/mL) by name override or category."""
    cleaned = " ".join(food_name.strip().lower().split())
    if cleaned in FOOD_DENSITY_OVERRIDES:
        return FOOD_DENSITY_OVERRIDES[cleaned]
    for override_key in sorted(FOOD_DENSITY_OVERRIDES, key=len, reverse=True):
        if override_key in cleaned:
            return FOOD_DENSITY_OVERRIDES[override_key]
    return FOOD_DENSITY_BY_CATEGORY.get(category.strip().lower(), DEFAULT_FOOD_DENSITY_G_PER_ML)


def resolve_unit_to_grams(
    quantity: float,
    unit: str,
    *,
    density_g_per_ml: float | None = None,
    piece_weight_g: float | None = None,
    custom_utensils: Mapping[str, float] | None = None,
) -> tuple[float, str]:
    """Convert a household utensil, piece, volume, or mass quantity into grams with provenance."""
    if quantity <= 0:
        raise NutritionUnitError(unit, "quantity must be positive")
    unit_key = _normalize_token(unit)
    if not unit_key:
        raise NutritionUnitError(unit, "unit cannot be empty")

    if unit_key in _MASS_UNITS_G:
        return round(quantity * _MASS_UNITS_G[unit_key], 2), f"mass:{unit_key}"

    density = (
        float(density_g_per_ml)
        if density_g_per_ml is not None and density_g_per_ml > 0
        else DEFAULT_FOOD_DENSITY_G_PER_ML
    )
    if unit_key in _VOLUME_UNITS_ML:
        return round(quantity * _VOLUME_UNITS_ML[unit_key] * density, 2), f"volume:{unit_key}"

    if custom_utensils:
        normalized_custom = {_normalize_token(k): float(v) for k, v in custom_utensils.items() if v > 0}
        alias_utensil = UTENSIL_UNIT_ALIASES.get(unit_key, unit_key)
        for candidate in (unit_key, alias_utensil):
            if candidate in normalized_custom:
                return round(quantity * normalized_custom[candidate] * density, 2), f"custom_utensil:{candidate}"

    canonical_utensil = UTENSIL_UNIT_ALIASES.get(unit_key, unit_key)
    if canonical_utensil in HOUSEHOLD_UTENSIL_PRESETS:
        vol_ml = HOUSEHOLD_UTENSIL_PRESETS[canonical_utensil]
        return round(quantity * vol_ml * density, 2), f"utensil:{canonical_utensil}"

    canonical_piece = PIECE_UNIT_ALIASES.get(unit_key, unit_key)
    if canonical_piece in PIECE_WEIGHT_PRESETS_G:
        has_override = piece_weight_g is not None and piece_weight_g > 0
        weight = float(piece_weight_g) if has_override else PIECE_WEIGHT_PRESETS_G[canonical_piece]
        return round(quantity * weight, 2), ("piece_override" if has_override else f"piece:{canonical_piece}")

    if unit_key in _GENERIC_PIECE_UNITS:
        if piece_weight_g is not None and piece_weight_g > 0:
            return round(quantity * float(piece_weight_g), 2), "piece:serving"
        raise NutritionUnitError(unit, "piece_weight_g is required for generic piece/serving units")

    raise NutritionUnitError(unit, "unsupported nutrition unit")
