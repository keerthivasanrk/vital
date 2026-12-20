"""Deterministic recipe nutrition arithmetic, yield conversion, and bowl capacity estimation."""

from dataclasses import dataclass
import math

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


@dataclass(frozen=True)
class BowlEstimate:
    mode: str
    capacity_ml: float
    food_volume_ml: float
    estimated_weight_g: float
    confidence_low_g: float
    confidence_high_g: float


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

    if mode == "basic":
        capacity_ml = UTENSIL_PRESETS_ML.get(utensil_preset, 220.0)
        uncertainty = 0.25
    elif mode == "intermediate":
        if top_diameter_cm and height_cm:
            r1 = top_diameter_cm / 2.0
            r2 = (bottom_diameter_cm / 2.0) if bottom_diameter_cm else (r1 * 0.72)
            # Conical frustum volume in cm^3 (== ml)
            capacity_ml = (math.pi * height_cm / 3.0) * (r1 * r1 + r1 * r2 + r2 * r2)
        else:
            capacity_ml = UTENSIL_PRESETS_ML.get(utensil_preset, 220.0)
        uncertainty = 0.15
    elif mode == "advanced":
        if depth_volume_ml and depth_volume_ml > 0:
            capacity_ml = depth_volume_ml / fill
            food_vol = depth_volume_ml
            est_g = round(food_vol * density_g_per_ml, 1)
            return BowlEstimate(
                mode="advanced",
                capacity_ml=round(capacity_ml, 1),
                food_volume_ml=round(food_vol, 1),
                estimated_weight_g=est_g,
                confidence_low_g=round(est_g * 0.90, 1),
                confidence_high_g=round(est_g * 1.10, 1),
            )
        capacity_ml = UTENSIL_PRESETS_ML.get(utensil_preset, 220.0)
        uncertainty = 0.12
    else:
        raise ValueError(f"Unsupported bowl estimation mode: {mode}")

    food_vol = capacity_ml * fill
    est_g = round(food_vol * density_g_per_ml, 1)
    return BowlEstimate(
        mode=mode,
        capacity_ml=round(capacity_ml, 1),
        food_volume_ml=round(food_vol, 1),
        estimated_weight_g=est_g,
        confidence_low_g=round(est_g * (1.0 - uncertainty), 1),
        confidence_high_g=round(est_g * (1.0 + uncertainty), 1),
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
) -> dict:
    """
    Deterministic ingredient nutrition calculation.
    When `is_raw_weight` is True, nutrition applies to raw nutrient basis directly
    and cooked output weight scales by `raw_to_cooked_ratio`.
    """
    # Nutrient density in foods table is stored on the food's canonical state (raw or cooked).
    # If raw weight is given for a food stored as cooked (ratio != 1.0), scale effective nutrient weight.
    effective_g = weight_g * raw_to_cooked_ratio if is_raw_weight else weight_g
    factor = effective_g / 100.0
    richness_mult = COOKING_RICHNESS_OIL_FACTOR.get(cooking_richness, 1.0)

    fat = round(fat_g_per_100g * factor * richness_mult, 2)
    extra_oil_kcal = (fat - (fat_g_per_100g * factor)) * 9.0
    calories = round((calories_per_100g * factor) + extra_oil_kcal, 2)
    protein = round(protein_g_per_100g * factor, 2)
    carbs = round(carbs_g_per_100g * factor, 2)
    fibre = round(fibre_g_per_100g * factor, 2)

    micros = {
        k: round(v * factor, 3) for k, v in (micronutrients_per_100g or {}).items()
    }
    return {
        "effective_weight_g": round(effective_g, 2),
        "calories": max(0.0, calories),
        "protein_g": protein,
        "carbs_g": carbs,
        "fat_g": max(0.0, fat),
        "fibre_g": fibre,
        "micronutrients": micros,
    }

