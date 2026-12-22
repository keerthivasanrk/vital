"""Deterministic objective arbitration, macro/micro targets, and dietary guidance."""

import math
from dataclasses import dataclass, field
from typing import Final

from app.modules.health.engine.conservative import ConservativeProfile
from app.modules.health.engine.constants import (
    ADULT_MICRONUTRIENT_REFERENCE,
    ADULT_MICRONUTRIENT_REFERENCE_FEMALE,
    ADULT_MICRONUTRIENT_REFERENCE_MALE,
    FORMULA_VERSION,
)
from app.modules.health.engine.energy import calculate_calorie_envelope
from app.modules.health.engine.hydration_activity import (
    calculate_activity_and_sleep_targets,
    calculate_hydration_target,
)

_HIGH_PROTEIN_GOALS = frozenset(
    {
        "muscle_building",
        "muscle_hypertrophy",
        "strength_development",
        "powerlifting",
        "calisthenics",
    }
)
_OPPOSING_GOALS: dict[str, frozenset[str]] = {
    "weight_loss": frozenset({"weight_gain", "muscle_building", "muscle_hypertrophy"}),
    "weight_gain": frozenset({"weight_loss"}),
    "muscle_building": frozenset({"weight_loss"}),
    "muscle_hypertrophy": frozenset({"weight_loss"}),
}


def _default_target_sources() -> list[str]:
    return [
        "issn-protein-2017",
        "issn-diets-2017",
        "icmr-nin-dgi-2024",
        "icmr-nin-rda-2024",
        "efsa-water-2010",
    ]


@dataclass(frozen=True, slots=True)
class TargetResult:
    """Guarded daily energy, macro, fibre, hydration, step, and micronutrient targets."""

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
    calorie_range_min: int = 0
    calorie_range_max: int = 0
    added_sugar_max_g: int = 25
    saturated_fat_max_g: int = 16
    sodium_max_mg: int = 2000
    conservative_mode: bool = False
    source_ids: list[str] = field(default_factory=_default_target_sources)


def arbitrate_objectives(
    primary_objective: str, secondary_objectives: list[str]
) -> tuple[str, list[str], list[str]]:
    """Resolve conflicting fitness objectives deterministically."""
    notes: list[str] = []
    filtered_secondary: list[str] = []
    conflicts_for_primary = _OPPOSING_GOALS.get(primary_objective, frozenset())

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


def select_micronutrient_reference(biological_sex: str | None) -> dict[str, float]:
    """Select ICMR-NIN 2020/2024 sex-specific adult micronutrient RDAs."""
    sex = (biological_sex or "").lower()
    if sex == "male":
        return dict(ADULT_MICRONUTRIENT_REFERENCE_MALE)
    if sex == "female":
        return dict(ADULT_MICRONUTRIENT_REFERENCE_FEMALE)
    return dict(ADULT_MICRONUTRIENT_REFERENCE)


_DIETARY_PATTERN_NOTES: Final[dict[str, str]] = {
    "jain": (
        "Jain dietary pattern noted: prioritize dairy/legume protein pairing, B12, iron, and root/allium-free meal filtering (informational only)."
    ),
    "vegan": (
        "Plant-based vegan pattern noted: highlight vitamin B12, iron absorption pairing, calcium, and complementary plant proteins (informational only)."
    ),
    "vegetarian": (
        "Plant-based preference noted: highlight B12, iron, and protein pairing in meal guidance (informational only)."
    ),
    "eggitarian": (
        "Eggitarian preference noted: pair eggs, dairy, and dals with vitamin C-rich foods for balanced iron and amino acids."
    ),
    "non_vegetarian": (
        "Omnivore pattern noted: pair lean protein choices with >= 25 g dietary fibre and < 7% saturated fat."
    ),
}


def _dietary_pattern_note(
    dietary_pattern: str | None, dietary_restrictions: list[str] | None
) -> str | None:
    pattern = (dietary_pattern or "").strip().lower()
    if pattern in _DIETARY_PATTERN_NOTES:
        return _DIETARY_PATTERN_NOTES[pattern]
    restrictions = {r.strip().lower() for r in (dietary_restrictions or []) if r and r.strip()}
    for key in ("jain", "vegan", "vegetarian", "eggitarian"):
        if key in restrictions:
            return _DIETARY_PATTERN_NOTES[key]
    return None


def calculate_nutrition_targets(
    *,
    weight_kg: float,
    bmi: float,
    tdee_kcal: float,
    primary_objective: str,
    biological_sex: str | None = None,
    dietary_restrictions: list[str] | None = None,
    country: str = "IN",
    conservative_profile: ConservativeProfile | None = None,
    dietary_pattern: str | None = None,
) -> TargetResult:
    """Compute guarded energy, macro, ICMR-NIN 2024 limits, hydration, and micro RDAs."""
    envelope = calculate_calorie_envelope(
        weight_kg=weight_kg,
        bmi=bmi,
        tdee_kcal=tdee_kcal,
        primary_objective=primary_objective,
        biological_sex=biological_sex,
        country=country,
        conservative_profile=conservative_profile,
    )
    raw_kcal = envelope.calorie_target_kcal
    safety_adjustments = list(envelope.adjustments)

    if primary_objective in _HIGH_PROTEIN_GOALS:
        protein_per_kg = 1.8
    elif primary_objective == "weight_loss":
        protein_per_kg = 1.6
    else:
        protein_per_kg = 1.3

    if conservative_profile and conservative_profile.max_protein_per_kg is not None:
        capped = min(protein_per_kg, conservative_profile.max_protein_per_kg)
        if capped < protein_per_kg:
            protein_per_kg = capped
            if conservative_profile.protein_note and conservative_profile.protein_note not in safety_adjustments:
                safety_adjustments.append(conservative_profile.protein_note)

    min_protein_g = math.ceil(weight_kg * 0.8)
    protein_g = max(min_protein_g, round(weight_kg * protein_per_kg))

    fat_g = max(35, round((raw_kcal * 0.27) / 9.0))
    remaining_kcal = raw_kcal - (protein_g * 4) - (fat_g * 9)
    if remaining_kcal < 200:
        fat_g = max(30, round((raw_kcal * 0.22) / 9.0))
        remaining_kcal = max(120, raw_kcal - (protein_g * 4) - (fat_g * 9))
        safety_adjustments.append("Adjusted fat ratio to preserve adequate carbohydrate energy.")

    carbs_g = max(30, round(remaining_kcal / 4.0))
    fibre_g = max(25, round((raw_kcal / 1000.0) * 14.0))
    added_sugar_max_g = max(15, round((raw_kcal * 0.05) / 4.0))
    saturated_fat_max_g = max(10, round((raw_kcal * 0.07) / 9.0))
    sodium_max_mg = 2000

    hydration_res = calculate_hydration_target(
        weight_kg=weight_kg,
        conservative_profile=conservative_profile,
    )
    activity_res = calculate_activity_and_sleep_targets(
        is_conservative=envelope.conservative_mode,
        goal=primary_objective,
    )
    safety_adjustments.extend(n for n in hydration_res.notes if n not in safety_adjustments)

    diet_note = _dietary_pattern_note(dietary_pattern, dietary_restrictions)
    if diet_note:
        safety_adjustments.append(diet_note)

    micros = select_micronutrient_reference(biological_sex)
    sources = list(dict.fromkeys(_default_target_sources() + envelope.source_ids + activity_res.source_ids))

    return TargetResult(
        calorie_target_kcal=raw_kcal,
        protein_g=protein_g,
        carbs_g=carbs_g,
        fat_g=fat_g,
        fibre_g=fibre_g,
        hydration_ml=hydration_res.hydration_ml,
        daily_steps_target=activity_res.daily_steps_target,
        micronutrients=micros,
        safety_adjustments=safety_adjustments,
        calorie_range_min=envelope.calorie_range_min,
        calorie_range_max=envelope.calorie_range_max,
        added_sugar_max_g=added_sugar_max_g,
        saturated_fat_max_g=saturated_fat_max_g,
        sodium_max_mg=sodium_max_mg,
        conservative_mode=envelope.conservative_mode,
        source_ids=sources,
    )
