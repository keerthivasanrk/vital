"""Primary-source physiological & nutritional constants for vital-health-v2.0.0."""

from dataclasses import dataclass
from typing import Final

FORMULA_VERSION: Final[str] = "vital-health-v2.0.0"

ACTIVITY_FACTORS: Final[dict[str, float]] = {
    "sedentary": 1.2,
    "lightly_active": 1.375,
    "moderately_active": 1.55,
    "very_active": 1.725,
    "extremely_active": 1.9,
}

SOUTH_ASIAN_COUNTRIES: Final[frozenset[str]] = frozenset({"IN", "PK", "BD", "LK", "NP"})

CALORIE_FLOOR_MALE: Final[int] = 1500
CALORIE_FLOOR_FEMALE: Final[int] = 1200
CALORIE_FLOOR_DEFAULT: Final[int] = 1350

MAX_WEEKLY_LOSS_PCT_BW: Final[float] = 0.75
MAX_SAFE_DEFICIT_KCAL: Final[int] = 500
KCAL_PER_KG_BODY_WEIGHT_EST: Final[float] = 7700.0

SAFE_HYDRATION_MIN_ML: Final[int] = 1600
MAX_DAILY_HYDRATION_ML: Final[int] = 4200
MAX_BOUNDED_HYDRATION_ML: Final[int] = 4800
EAH_HOURLY_CLEARANCE_WARN_ML: Final[int] = 800

WHO_AEROBIC_MIN_MINUTES: Final[int] = 150
WHO_AEROBIC_TARGET_MINUTES: Final[int] = 300
WHO_STRENGTH_DAYS: Final[int] = 2

AASM_SLEEP_MIN_H: Final[float] = 7.0
AASM_SLEEP_MAX_H: Final[float] = 9.0

# ICMR-NIN 2020/2024 Recommended Dietary Allowances (adult males, reference 65 kg)
ADULT_MICRONUTRIENT_REFERENCE_MALE: Final[dict[str, float]] = {
    "vitamin_a_mcg": 1000.0,
    "vitamin_b1_mg": 1.8,
    "vitamin_b2_mg": 2.5,
    "vitamin_b3_mg": 18.0,
    "vitamin_b6_mg": 2.4,
    "vitamin_b12_mcg": 2.2,
    "folate_mcg": 300.0,
    "vitamin_c_mg": 80.0,
    "vitamin_d_mcg": 15.0,
    "vitamin_e_mg": 10.0,
    "vitamin_k_mcg": 55.0,
    "calcium_mg": 1000.0,
    "iron_mg": 19.0,
    "magnesium_mg": 440.0,
    "zinc_mg": 17.0,
    "potassium_mg": 3500.0,
    "sodium_mg": 2000.0,
}

# ICMR-NIN 2020/2024 Recommended Dietary Allowances (adult females, reference 55 kg)
ADULT_MICRONUTRIENT_REFERENCE_FEMALE: Final[dict[str, float]] = {
    "vitamin_a_mcg": 840.0,
    "vitamin_b1_mg": 1.4,
    "vitamin_b2_mg": 1.9,
    "vitamin_b3_mg": 14.0,
    "vitamin_b6_mg": 1.9,
    "vitamin_b12_mcg": 2.2,
    "folate_mcg": 220.0,
    "vitamin_c_mg": 65.0,
    "vitamin_d_mcg": 15.0,
    "vitamin_e_mg": 10.0,
    "vitamin_k_mcg": 55.0,
    "calcium_mg": 1000.0,
    "iron_mg": 29.0,
    "magnesium_mg": 370.0,
    "zinc_mg": 13.2,
    "potassium_mg": 3500.0,
    "sodium_mg": 2000.0,
}

# Backwards-compatible default reference dictionary used by nutrition/meal_summary.py
ADULT_MICRONUTRIENT_REFERENCE: Final[dict[str, float]] = dict(ADULT_MICRONUTRIENT_REFERENCE_MALE)

# ICMR-NIN 2020/2024 Tolerable Upper Limits (daily; magnesium_supplement_mg = non-food supplement UL)
MICRONUTRIENT_TUL: Final[dict[str, float]] = {
    "iron_mg": 45.0,
    "calcium_mg": 2500.0,
    "zinc_mg": 40.0,
    "magnesium_supplement_mg": 350.0,
    "folate_mcg": 1000.0,
    "vitamin_a_mcg": 3000.0,
    "vitamin_c_mg": 2000.0,
    "vitamin_d_mcg": 100.0,
    "vitamin_b6_mg": 100.0,
}

CONSTANT_SOURCE_MAP: Final[dict[str, tuple[str, ...]]] = {
    "ACTIVITY_FACTORS": ("mifflin-st-jeor-1990", "who-pa-2020"),
    "CALORIE_FLOORS": ("issn-diets-2017", "icmr-nin-dgi-2024"),
    "WEEKLY_LOSS_CAPS": ("issn-diets-2017",),
    "HYDRATION_BOUNDS": ("efsa-water-2010", "icmr-nin-dgi-2024"),
    "WHO_ACTIVITY_TARGETS": ("who-pa-2020", "acsm-rt-2026"),
    "AASM_SLEEP_TARGETS": ("aasm-sleep-2015",),
    "MICRONUTRIENT_REFERENCES": ("icmr-nin-rda-2024", "icmr-nin-dgi-2024"),
}


@dataclass(frozen=True, slots=True)
class InvalidEngineInputError(ValueError):
    """Typed boundary validation error for deterministic engine inputs."""

    field_name: str
    reason: str

    def __str__(self) -> str:
        return f"Invalid {self.field_name}: {self.reason}"
