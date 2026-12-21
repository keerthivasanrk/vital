"""Deterministic recipe nutrition arithmetic, yield conversion, and bowl capacity estimation."""

import math
from dataclasses import dataclass
from enum import StrEnum
from typing import Any, assert_never

from app.core.errors import VitalAppError


class NutrientBasis(StrEnum):
    """Canonical mass reference state for stored nutrient values per 100 g."""

    RAW = "raw"
    COOKED = "cooked"


class BowlMode(StrEnum):
    """Supported bowl/portion geometry estimation modes."""

    BASIC = "basic"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"


class PortionMethod(StrEnum):
    """Supported portion estimation uncertainty profiles."""

    BASIC = "basic"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"
    USER_CORRECTION = "user_correction"
    CATALOG_DEFAULT = "catalog_default"


UTENSIL_PRESETS_ML: dict[str, float] = {
    "small_katori": 120.0,
    "medium_bowl": 220.0,
    "large_bowl": 350.0,
    "standard_plate_portion": 250.0,
    "glass": 250.0,
    "tablespoon": 15.0,
}

COOKING_RICHNESS_OIL_FACTOR: dict[str, float] = {
    "home_light": 0.90,
    "standard": 1.00,
    "restaurant_rich": 1.20,
}

_METHOD_UNCERTAINTY: dict[PortionMethod, float] = {
    PortionMethod.ADVANCED: 0.10,
    PortionMethod.INTERMEDIATE: 0.15,
    PortionMethod.BASIC: 0.25,
    PortionMethod.USER_CORRECTION: 0.10,
    PortionMethod.CATALOG_DEFAULT: 0.20,
}


@dataclass(frozen=True, slots=True)
class BowlEstimate:
    """Bowl capacity and mass estimate with calibrated confidence bounds."""

    mode: str
    capacity_ml: float
    food_volume_ml: float
    estimated_weight_g: float
    confidence_low_g: float
    confidence_high_g: float


@dataclass(frozen=True, slots=True)
class PortionRange:
    """Portion estimate with guaranteed invariant confidence_low_g <= estimated_g <= confidence_high_g."""

    estimated_g: float
    confidence_low_g: float
    confidence_high_g: float
    uncertainty_pct: float


def estimate_portion_with_range(
    *,
    estimated_g: float,
    method: str = "basic",
    confidence: float | None = None,
    personalized: bool = False,
) -> PortionRange:
    """Compute bounded confidence interval [low, high] guaranteed to bracket estimated_g."""
    effective_method_key = "user_correction" if personalized else method.strip().lower()
    try:
        parsed_method = PortionMethod(effective_method_key)
    except ValueError:
        parsed_method = PortionMethod.BASIC

    base_u = _METHOD_UNCERTAINTY[parsed_method]
    if confidence is not None:
        clamped_conf = max(0.0, min(1.0, float(confidence)))
        u = max(0.05, min(0.35, base_u * (1.2 - 0.4 * clamped_conf)))
    else:
        u = base_u

    est = round(max(0.1, float(estimated_g)), 1)
    low = min(est, round(est * (1.0 - u), 1))
    high = max(est, round(est * (1.0 + u), 1))
    return PortionRange(
        estimated_g=est,
        confidence_low_g=low,
        confidence_high_g=high,
        uncertainty_pct=round(u * 100.0, 1),
    )


def estimate_bowl_weight(
    *,
    mode: str,
    density_g_per_ml: float,
    fill_ratio: float = 0.85,
    utensil_preset: str = "medium_bowl",
    top_diameter_cm: float | None = None,
    bottom_diameter_cm: float | None = None,
    height_cm: float | None = None,
    depth_volume_ml: float | None = None,
) -> BowlEstimate:
    """Estimate food weight across Basic, Intermediate, and Advanced bowl modes."""
    fill = max(0.1, min(1.0, fill_ratio))
    try:
        parsed_mode = BowlMode(mode.strip().lower())
    except ValueError as exc:
        raise VitalAppError(
            status_code=400,
            error_code="unsupported_bowl_mode",
            title="Unsupported Bowl Mode",
            detail=f"Unsupported bowl estimation mode: {mode}",
        ) from exc

    match parsed_mode:
        case BowlMode.BASIC:
            capacity_ml = UTENSIL_PRESETS_ML.get(utensil_preset, 220.0)
            food_vol = capacity_ml * fill
        case BowlMode.INTERMEDIATE:
            if top_diameter_cm and height_cm:
                r1 = top_diameter_cm / 2.0
                r2 = (bottom_diameter_cm / 2.0) if bottom_diameter_cm else (r1 * 0.72)
                capacity_ml = (math.pi * height_cm / 3.0) * (r1 * r1 + r1 * r2 + r2 * r2)
            else:
                capacity_ml = UTENSIL_PRESETS_ML.get(utensil_preset, 220.0)
            food_vol = capacity_ml * fill
        case BowlMode.ADVANCED:
            if depth_volume_ml and depth_volume_ml > 0:
                capacity_ml = depth_volume_ml / fill
                food_vol = depth_volume_ml
            else:
                capacity_ml = UTENSIL_PRESETS_ML.get(utensil_preset, 220.0)
                food_vol = capacity_ml * fill
        case unreachable:
            assert_never(unreachable)

    est_range = estimate_portion_with_range(
        estimated_g=food_vol * density_g_per_ml,
        method=parsed_mode.value,
    )
    return BowlEstimate(
        mode=parsed_mode.value,
        capacity_ml=round(capacity_ml, 1),
        food_volume_ml=round(food_vol, 1),
        estimated_weight_g=est_range.estimated_g,
        confidence_low_g=est_range.confidence_low_g,
        confidence_high_g=est_range.confidence_high_g,
    )


def compute_ingredient_nutrition(
    *,
    weight_g: float,
    calories_per_100g: float,
    protein_g_per_100g: float,
    carbs_g_per_100g: float,
    fat_g_per_100g: float,
    fibre_g_per_100g: float,
    micronutrients_per_100g: dict[str, float] | None = None,
    is_raw_weight: bool = False,
    raw_to_cooked_ratio: float = 1.0,
    cooking_richness: str = "standard",
    nutrient_basis: str = "cooked",
) -> dict[str, Any]:
    """Deterministic ingredient nutrition accounting for raw-vs-cooked food nutrient basis."""
    try:
        basis = NutrientBasis(nutrient_basis.strip().lower())
    except ValueError:
        basis = NutrientBasis.COOKED

    ratio = raw_to_cooked_ratio if raw_to_cooked_ratio > 0 else 1.0
    match (bool(is_raw_weight), basis):
        case (True, NutrientBasis.COOKED):
            effective_g = weight_g * ratio
            cooked_yield_g = weight_g * ratio
        case (True, NutrientBasis.RAW):
            effective_g = weight_g
            cooked_yield_g = weight_g * ratio
        case (False, NutrientBasis.COOKED):
            effective_g = weight_g
            cooked_yield_g = weight_g
        case (False, NutrientBasis.RAW):
            effective_g = weight_g / ratio
            cooked_yield_g = weight_g
        case unreachable:
            assert_never(unreachable)

    factor = effective_g / 100.0
    richness_mult = COOKING_RICHNESS_OIL_FACTOR.get(cooking_richness, 1.0)

    fat = round(fat_g_per_100g * factor * richness_mult, 2)
    extra_oil_kcal = (fat - (fat_g_per_100g * factor)) * 9.0
    calories = round((calories_per_100g * factor) + extra_oil_kcal, 2)
    protein = round(protein_g_per_100g * factor, 2)
    carbs = round(carbs_g_per_100g * factor, 2)
    fibre = round(fibre_g_per_100g * factor, 2)

    micros = {k: round(v * factor, 3) for k, v in (micronutrients_per_100g or {}).items()}
    return {
        "effective_weight_g": round(effective_g, 2),
        "cooked_yield_g": round(cooked_yield_g, 2),
        "nutrient_basis": basis.value,
        "calories": max(0.0, calories),
        "protein_g": protein,
        "carbs_g": carbs,
        "fat_g": max(0.0, fat),
        "fibre_g": fibre,
        "micronutrients": micros,
    }
