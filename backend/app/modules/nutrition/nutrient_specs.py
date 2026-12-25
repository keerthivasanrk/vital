"""Metadata specifications and upper-limit constants for the 24 tracked nutrients."""

from typing import Final

from app.modules.health.engine import MICRONUTRIENT_TUL

SUMMARY_NOTICE: Final[str] = (
    "Best-fit estimate for today — unmeasured nutrients are shown as not available, never zero."
)
SINGLE_DAY_DISCLAIMER: Final[str] = (
    "Single-day food logs show estimated intake vs reference guidelines and do not diagnose nutrient deficiencies."
)

NUTRIENT_SPECS: Final[tuple[tuple[str, str, str, str, float], ...]] = (
    ("energy_kcal", "Energy", "macros", "kcal", 2000.0),
    ("protein_g", "Protein", "macros", "g", 100.0),
    ("carbs_g", "Carbohydrates", "macros", "g", 220.0),
    ("sugar_g", "Total Sugars", "macros", "g", 50.0),
    ("added_sugar_g", "Added Sugars", "macros", "g", 25.0),
    ("fibre_g", "Dietary Fibre", "macros", "g", 30.0),
    ("fat_g", "Total Fat", "macros", "g", 65.0),
    ("saturated_fat_g", "Saturated Fat", "lipids", "g", 16.0),
    ("mufa_g", "Monounsaturated Fat (MUFA)", "lipids", "g", 22.0),
    ("pufa_g", "Polyunsaturated Fat (PUFA)", "lipids", "g", 18.0),
    ("omega3_g", "Omega-3 Fatty Acids", "lipids", "g", 1.6),
    ("sodium_mg", "Sodium", "minerals", "mg", 2000.0),
    ("potassium_mg", "Potassium", "minerals", "mg", 3500.0),
    ("calcium_mg", "Calcium", "minerals", "mg", 1000.0),
    ("iron_mg", "Iron", "minerals", "mg", 19.0),
    ("magnesium_mg", "Magnesium", "minerals", "mg", 440.0),
    ("zinc_mg", "Zinc", "minerals", "mg", 17.0),
    ("vitamin_a_mcg", "Vitamin A", "vitamins", "mcg", 1000.0),
    ("vitamin_b12_mcg", "Vitamin B12", "vitamins", "mcg", 2.2),
    ("vitamin_c_mg", "Vitamin C", "vitamins", "mg", 80.0),
    ("vitamin_d_mcg", "Vitamin D", "vitamins", "mcg", 15.0),
    ("vitamin_e_mg", "Vitamin E", "vitamins", "mg", 10.0),
    ("vitamin_k_mcg", "Vitamin K", "vitamins", "mcg", 55.0),
    ("folate_mcg", "Folate", "vitamins", "mcg", 300.0),
)

NUTRIENT_SPEC_BY_KEY: Final[dict[str, tuple[str, str, str, str, float]]] = {
    spec[0]: spec for spec in NUTRIENT_SPECS
}

MODERATION_NUTRIENTS: Final[frozenset[str]] = frozenset(
    {"sodium_mg", "added_sugar_g", "saturated_fat_g", "sugar_g"}
)

UPPER_LIMITS: Final[dict[str, float]] = {
    **{k: v for k, v in MICRONUTRIENT_TUL.items() if k in NUTRIENT_SPEC_BY_KEY},
    "sodium_mg": 2000.0,
}

TARGET_KEY_ALIASES: Final[dict[str, str]] = {
    "calories": "energy_kcal",
    "calorie_target_kcal": "energy_kcal",
    "added_sugar_max_g": "added_sugar_g",
    "saturated_fat_max_g": "saturated_fat_g",
    "sodium_max_mg": "sodium_mg",
}
