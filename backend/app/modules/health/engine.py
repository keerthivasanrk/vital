"""Deterministic, versioned physiological & nutritional calculation engine."""

from dataclasses import dataclass, field
from typing import Literal

FORMULA_VERSION = "vital-health-v1.0.0"

ACTIVITY_FACTORS: dict[str, float] = {
    "sedentary": 1.2,
    "lightly_active": 1.375,
    "moderately_active": 1.55,
    "very_active": 1.725,
    "extremely_active": 1.9,
}

# Reference adult micronutrient daily guidelines (informational, not diagnostic)
ADULT_MICRONUTRIENT_REFERENCE: dict[str, float] = {
    "vitamin_a_mcg": 900.0,
    "vitamin_b1_mg": 1.2,
    "vitamin_b2_mg": 1.3,
    "vitamin_b3_mg": 16.0,
    "vitamin_b6_mg": 1.3,
    "vitamin_b12_mcg": 2.4,
    "vitamin_c_mg": 80.0,
    "vitamin_d_mcg": 15.0,
    "vitamin_e_mg": 15.0,
    "vitamin_k_mcg": 100.0,
    "calcium_mg": 1000.0,
    "iron_mg": 14.0,
    "magnesium_mg": 380.0,
    "zinc_mg": 11.0,
    "potassium_mg": 3500.0,
    "sodium_mg": 2000.0,
}

CALORIE_FLOOR_MALE = 1500
CALORIE_FLOOR_FEMALE = 1200
CALORIE_FLOOR_DEFAULT = 1350


@dataclass(frozen=True)
class BMIResult:
    bmi: float
    category: str
    standard_who_category: str
    regional_guidance: str
    waist_to_height_ratio: float | None
    safety_notes: list[str] = field(default_factory=list)
    formula_version: str = FORMULA_VERSION


@dataclass(frozen=True)
class BMRResult:
    bmr_kcal: float
    equation: str
    requires_professional_review: bool
    notes: list[str] = field(default_factory=list)
    formula_version: str = FORMULA_VERSION


@dataclass(frozen=True)
class TDEEResult:
    tdee_kcal: float
    activity_level: str
    activity_factor: float
    formula_version: str = FORMULA_VERSION


@dataclass(frozen=True)
class TargetResult:
    calorie_target_kcal: int
    protein_g: int
    carbs_g: int
    fat_g: int
    fibre_g: int
    hydration_ml: int
    daily_steps_target: int
    micronutrients: dict[str, float]
    safety_adjustments: list[str] = field(default_factory=list)
    formula_version: str = FORMULA_VERSION


def calculate_bmi(
    *,
    weight_kg: float,
    height_cm: float,
    country: str = "IN",
    waist_cm: float | None = None,
    muscle_mass_kg: float | None = None,
    body_fat_pct: float | None = None,
) -> BMIResult:
    if weight_kg <= 0 or height_cm <= 0:
        raise ValueError("weight_kg and height_cm must be positive.")

    height_m = height_cm / 100.0
    bmi = round(weight_kg / (height_m * height_m), 2)

    if bmi < 18.5:
        who_cat = "underweight"
    elif bmi < 25.0:
        who_cat = "normal"
    elif bmi < 30.0:
        who_cat = "overweight"
    else:
        who_cat = "obese"

    # South Asian / India cardiometabolic screening thresholds
    if country.upper() in {"IN", "PK", "BD", "LK", "NP"}:
        if bmi < 18.5:
            regional_cat = "underweight"
        elif bmi < 23.0:
            regional_cat = "normal_asian_cutoff"
        elif bmi < 25.0:
            regional_cat = "overweight_asian_cutoff"
        else:
            regional_cat = "obese_asian_cutoff"
        regional_guidance = (
            "South Asian reference thresholds applied alongside waist and body-composition context."
        )
    else:
        regional_cat = who_cat
        regional_guidance = "Standard WHO adult BMI reference thresholds applied."

    whtr = round(waist_cm / height_cm, 3) if waist_cm and waist_cm > 0 else None
    notes: list[str] = [
        "BMI is a screening indicator, not a complete measure of body composition or health."
    ]
    if whtr is not None and whtr >= 0.5:
        notes.append("Waist-to-height ratio >= 0.50 suggests elevated central adiposity risk.")
    if (body_fat_pct is not None and body_fat_pct <= 16.0 and bmi >= 25.0) or (
        muscle_mass_kg is not None and muscle_mass_kg / weight_kg >= 0.45 and bmi >= 25.0
    ):
        notes.append(
            "Elevated BMI alongside high lean/muscle mass: do not treat BMI alone as a weight-loss trigger."
        )

    return BMIResult(
        bmi=bmi,
        category=regional_cat,
        standard_who_category=who_cat,
        regional_guidance=regional_guidance,
        waist_to_height_ratio=whtr,
        safety_notes=notes,
    )


def calculate_bmr(
    *,
    weight_kg: float,
    height_cm: float,
    age_years: int,
    biological_sex: Literal["male", "female", "other", "prefer_not_to_say"] | str | None,
    body_fat_pct: float | None = None,
) -> BMRResult:
    if weight_kg <= 0 or height_cm <= 0 or age_years < 18:
        raise ValueError("Valid adult measurements (age >= 18) required for BMR calculation.")

    notes: list[str] = [
        "BMR is a predictive equation estimate, not a direct metabolic measurement."
    ]

    # Prefer Katch-McArdle when reliable body fat % is provided (improves muscular athlete accuracy)
    if body_fat_pct is not None and 5.0 <= body_fat_pct <= 60.0:
        lean_mass_kg = weight_kg * (1.0 - body_fat_pct / 100.0)
        bmr = round(370.0 + (21.6 * lean_mass_kg), 2)
        return BMRResult(
            bmr_kcal=bmr,
            equation="katch_mcardle",
            requires_professional_review=False,
            notes=notes + ["Used Katch-McArdle equation based on reported body-fat percentage."],
        )

    sex = (biological_sex or "").lower()
    if sex == "male":
        bmr = round((10.0 * weight_kg) + (6.25 * height_cm) - (5.0 * age_years) + 5.0, 2)
        return BMRResult(
            bmr_kcal=bmr,
            equation="mifflin_st_jeor_male",
            requires_professional_review=False,
            notes=notes,
        )
    if sex == "female":
        bmr = round((10.0 * weight_kg) + (6.25 * height_cm) - (5.0 * age_years) - 161.0, 2)
        return BMRResult(
            bmr_kcal=bmr,
            equation="mifflin_st_jeor_female",
            requires_professional_review=False,
            notes=notes,
        )

    # Neutral estimation pathway for users where binary Mifflin-St Jeor assumptions don't fit
    male_est = (10.0 * weight_kg) + (6.25 * height_cm) - (5.0 * age_years) + 5.0
    female_est = (10.0 * weight_kg) + (6.25 * height_cm) - (5.0 * age_years) - 161.0
    bmr = round((male_est + female_est) / 2.0, 2)
    notes.append(
        "Midpoint estimation used because biological sex was not specified as male/female; review with a qualified professional if needed."
    )
    return BMRResult(
        bmr_kcal=bmr,
        equation="mifflin_st_jeor_midpoint_review",
        requires_professional_review=True,
        notes=notes,
    )


def calculate_tdee(*, bmr_kcal: float, activity_level: str) -> TDEEResult:
    factor = ACTIVITY_FACTORS.get(activity_level)
    if factor is None:
        raise ValueError(f"Unsupported activity_level: {activity_level}")
    return TDEEResult(
        tdee_kcal=round(bmr_kcal * factor, 2),
        activity_level=activity_level,
        activity_factor=factor,
    )


def arbitrate_objectives(
    primary_objective: str, secondary_objectives: list[str]
) -> tuple[str, list[str], list[str]]:
    """Resolve conflicting fitness objectives deterministically."""
    notes: list[str] = []
    filtered_secondary: list[str] = []
    opposing = {
        "weight_loss": {"weight_gain", "muscle_building", "muscle_hypertrophy"},
        "weight_gain": {"weight_loss"},
        "muscle_building": {"weight_loss"},
        "muscle_hypertrophy": {"weight_loss"},
    }
    conflicts_for_primary = opposing.get(primary_objective, set())

    for sec in secondary_objectives:
        if sec == primary_objective:
            continue
        if sec in conflicts_for_primary:
            notes.append(
                f"Removed conflicting secondary objective '{sec}' in favor of primary objective '{primary_objective}'."
            )
            continue
        filtered_secondary.append(sec)

    if primary_objective in {"muscle_building", "muscle_hypertrophy", "strength_development"} and any(
        s in {"running", "cycling", "swimming"} for s in filtered_secondary
    ):
        notes.append(
            "Balanced hypertrophy/strength volume with endurance conditioning to prevent overtraining."
        )
    if "calisthenics" in filtered_secondary and primary_objective in {"muscle_building", "gym_training"}:
        notes.append(
            "Integrated calisthenics skill work at start of sessions while preserving main resistance volume."
        )
    return primary_objective, filtered_secondary, notes


def calculate_nutrition_targets(
    *,
    weight_kg: float,
    bmi: float,
    tdee_kcal: float,
    primary_objective: str,
    biological_sex: str | None = None,
    dietary_restrictions: list[str] | None = None,
) -> TargetResult:
    safety_adjustments: list[str] = []
    sex = (biological_sex or "").lower()
    calorie_floor = (
        CALORIE_FLOOR_MALE
        if sex == "male"
        else CALORIE_FLOOR_FEMALE if sex == "female" else CALORIE_FLOOR_DEFAULT
    )

    if primary_objective == "weight_loss":
        if bmi < 18.5:
            raw_kcal = round(tdee_kcal)
            safety_adjustments.append(
                "Weight-loss deficit blocked because BMI is below 18.5; set to maintenance intake."
            )
        else:
            raw_kcal = round(tdee_kcal - 400)
            if raw_kcal < calorie_floor:
                raw_kcal = calorie_floor
                safety_adjustments.append(
                    f"Calorie target raised to minimum safe adult floor ({calorie_floor} kcal/day)."
                )
    elif primary_objective == "weight_gain":
        raw_kcal = round(tdee_kcal + 350)
    elif primary_objective in {"muscle_building", "muscle_hypertrophy", "powerlifting", "strength_development"}:
        raw_kcal = round(tdee_kcal + 250)
    else:
        raw_kcal = round(tdee_kcal)

    # Protein scaling by objective
    if primary_objective in {"muscle_building", "muscle_hypertrophy", "strength_development", "powerlifting", "calisthenics"}:
        protein_per_kg = 1.8
    elif primary_objective == "weight_loss":
        protein_per_kg = 1.6
    else:
        protein_per_kg = 1.3

    protein_g = round(weight_kg * protein_per_kg)
    fat_kcal = round(raw_kcal * 0.27)
    fat_g = max(35, round(fat_kcal / 9.0))

    remaining_kcal = raw_kcal - (protein_g * 4) - (fat_g * 9)
    if remaining_kcal < 200:
        # Rebalance fat down slightly if protein takes large fraction on low-kcal budget
        fat_g = max(30, round((raw_kcal * 0.22) / 9.0))
        remaining_kcal = max(120, raw_kcal - (protein_g * 4) - (fat_g * 9))
        safety_adjustments.append("Adjusted fat ratio to preserve adequate carbohydrate energy.")

    carbs_g = round(remaining_kcal / 4.0)
    fibre_g = max(25, round((raw_kcal / 1000.0) * 14.0))
    hydration_ml = max(2200, min(4200, round(weight_kg * 35.0)))
    steps_target = 10000 if primary_objective in {"weight_loss", "walking", "general_fitness"} else 8000

    micros = dict(ADULT_MICRONUTRIENT_REFERENCE)
    if sex == "female":
        micros["iron_mg"] = 18.0
    if dietary_restrictions and any(r.lower() in {"vegan", "vegetarian"} for r in dietary_restrictions):
        safety_adjustments.append(
            "Plant-based preference noted: highlight B12, iron, and protein pairing in meal guidance (informational only)."
        )

    return TargetResult(
        calorie_target_kcal=raw_kcal,
        protein_g=protein_g,
        carbs_g=carbs_g,
        fat_g=fat_g,
        fibre_g=fibre_g,
        hydration_ml=hydration_ml,
        daily_steps_target=steps_target,
        micronutrients=micros,
        safety_adjustments=safety_adjustments,
    )
