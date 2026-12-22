"""Deterministic BMR, TDEE, and calorie safety-envelope calculations."""

from dataclasses import dataclass, field
from typing import Literal, assert_never

from app.modules.health.engine.conservative import ConservativeProfile
from app.modules.health.engine.constants import (
    ACTIVITY_FACTORS,
    CALORIE_FLOOR_DEFAULT,
    CALORIE_FLOOR_FEMALE,
    CALORIE_FLOOR_MALE,
    FORMULA_VERSION,
    KCAL_PER_KG_BODY_WEIGHT_EST,
    MAX_SAFE_DEFICIT_KCAL,
    MAX_WEEKLY_LOSS_PCT_BW,
    SOUTH_ASIAN_COUNTRIES,
    InvalidEngineInputError,
)

_HYPERTROPHY_GOALS = frozenset(
    {"muscle_building", "muscle_hypertrophy", "powerlifting", "strength_development"}
)


def _default_tdee_sources() -> list[str]:
    return ["mifflin-st-jeor-1990", "who-pa-2020"]


def _default_envelope_sources() -> list[str]:
    return ["issn-diets-2017", "mifflin-st-jeor-1990", "icmr-nin-dgi-2024"]


@dataclass(frozen=True, slots=True)
class BMRResult:
    """Basal metabolic rate estimate with equation provenance and ethnic variance note."""

    bmr_kcal: float
    equation: str
    requires_professional_review: bool
    notes: list[str] = field(default_factory=list)
    formula_version: str = FORMULA_VERSION
    bmr_uncertainty_note: str = ""
    source_ids: list[str] = field(default_factory=list)


@dataclass(frozen=True, slots=True)
class TDEEResult:
    """Total daily energy expenditure derived from BMR and physical activity multiplier."""

    tdee_kcal: float
    activity_level: str
    activity_factor: float
    formula_version: str = FORMULA_VERSION
    source_ids: list[str] = field(default_factory=_default_tdee_sources)


@dataclass(frozen=True, slots=True)
class CalorieEnvelopeResult:
    """Guarded daily calorie target and calibration range respecting floors and caps."""

    calorie_target_kcal: int
    calorie_range_min: int
    calorie_range_max: int
    safety_floor_kcal: int
    applied_delta_kcal: int
    weekly_rate_cap_kcal: int
    conservative_mode: bool
    adjustments: list[str] = field(default_factory=list)
    source_ids: list[str] = field(default_factory=_default_envelope_sources)
    formula_version: str = FORMULA_VERSION


def _uncertainty_note(country: str, *, used_katch_mcardle: bool) -> str:
    is_south_asian = country.upper() in SOUTH_ASIAN_COUNTRIES
    if is_south_asian:
        prefix = (
            "Katch-McArdle estimates resting energy from lean mass (BIA body-fat inputs carry device variance); "
            if used_katch_mcardle
            else "Mifflin-St Jeor can overestimate resting energy by -5% to -7% in South Asian cohorts; "
        )
        return f"{prefix}your target displays an adaptive calibration range rather than a single rigid cutoff."
    if used_katch_mcardle:
        return "Katch-McArdle estimates resting energy from reported body-fat percentage; consumer BIA scales carry wider error than clinical DXA."
    return "Mifflin-St Jeor predicts resting energy within +/-10% for most adults; individual biofeedback refines intake over time."


def calculate_bmr(
    *,
    weight_kg: float,
    height_cm: float,
    age_years: int,
    biological_sex: Literal["male", "female", "other", "prefer_not_to_say"] | str | None,
    body_fat_pct: float | None = None,
    country: str = "IN",
) -> BMRResult:
    """Compute predictive BMR via Katch-McArdle (when BF% is valid) or Mifflin-St Jeor."""
    if weight_kg <= 0:
        raise InvalidEngineInputError("weight_kg", "must be positive")
    if height_cm <= 0:
        raise InvalidEngineInputError("height_cm", "must be positive")
    if age_years < 18:
        raise InvalidEngineInputError("age_years", "adult minimum age is 18")

    notes: list[str] = [
        "BMR is a predictive equation estimate, not a direct metabolic measurement."
    ]
    if body_fat_pct is not None and 5.0 <= body_fat_pct <= 60.0:
        lean_mass_kg = weight_kg * (1.0 - body_fat_pct / 100.0)
        bmr = round(370.0 + (21.6 * lean_mass_kg), 2)
        return BMRResult(
            bmr_kcal=bmr,
            equation="katch_mcardle",
            requires_professional_review=False,
            notes=notes + ["Used Katch-McArdle equation based on reported body-fat percentage."],
            bmr_uncertainty_note=_uncertainty_note(country, used_katch_mcardle=True),
            source_ids=["katch-mcardle-1996", "icmr-nin-dgi-2024"],
        )

    sex = (biological_sex or "").lower()
    uncertainty = _uncertainty_note(country, used_katch_mcardle=False)
    msj_sources = ["mifflin-st-jeor-1990", "icmr-nin-dgi-2024"]
    base = (10.0 * weight_kg) + (6.25 * height_cm) - (5.0 * age_years)
    sex_variant: Literal["male", "female", "neutral"] = (
        "male" if sex == "male" else "female" if sex == "female" else "neutral"
    )
    match sex_variant:
        case "male":
            return BMRResult(
                bmr_kcal=round(base + 5.0, 2), equation="mifflin_st_jeor_male",
                requires_professional_review=False, notes=notes,
                bmr_uncertainty_note=uncertainty, source_ids=msj_sources,
            )
        case "female":
            return BMRResult(
                bmr_kcal=round(base - 161.0, 2), equation="mifflin_st_jeor_female",
                requires_professional_review=False, notes=notes,
                bmr_uncertainty_note=uncertainty, source_ids=msj_sources,
            )
        case "neutral":
            notes.append(
                "Midpoint estimation used because biological sex was not specified as male/female; review with a qualified professional if needed."
            )
            return BMRResult(
                bmr_kcal=round(((base + 5.0) + (base - 161.0)) / 2.0, 2),
                equation="mifflin_st_jeor_midpoint_review",
                requires_professional_review=True, notes=notes,
                bmr_uncertainty_note=uncertainty, source_ids=msj_sources,
            )
        case unreachable:
            assert_never(unreachable)


def calculate_tdee(*, bmr_kcal: float, activity_level: str) -> TDEEResult:
    """Multiply predictive BMR by validated PAL activity factor."""
    if bmr_kcal <= 0:
        raise InvalidEngineInputError("bmr_kcal", "must be positive")
    factor = ACTIVITY_FACTORS.get(activity_level)
    if factor is None:
        raise InvalidEngineInputError("activity_level", f"unsupported activity_level: {activity_level}")
    return TDEEResult(
        tdee_kcal=round(bmr_kcal * factor, 2),
        activity_level=activity_level,
        activity_factor=factor,
    )


def calculate_calorie_envelope(
    *,
    weight_kg: float,
    bmi: float,
    tdee_kcal: float,
    primary_objective: str,
    biological_sex: str | None = None,
    country: str = "IN",
    conservative_profile: ConservativeProfile | None = None,
) -> CalorieEnvelopeResult:
    """Compute calorie target and adaptive bounds under weekly-rate and safety floors."""
    if weight_kg <= 0:
        raise InvalidEngineInputError("weight_kg", "must be positive")
    if tdee_kcal <= 0:
        raise InvalidEngineInputError("tdee_kcal", "must be positive")

    sex = (biological_sex or "").lower()
    floor = (
        CALORIE_FLOOR_MALE
        if sex == "male"
        else CALORIE_FLOOR_FEMALE if sex == "female" else CALORIE_FLOOR_DEFAULT
    )
    weekly_cap_kcal = min(
        MAX_SAFE_DEFICIT_KCAL,
        max(200, round(weight_kg * (MAX_WEEKLY_LOSS_PCT_BW / 100.0) * (KCAL_PER_KG_BODY_WEIGHT_EST / 7.0))),
    )
    adjustments: list[str] = []
    conservative_active = bool(conservative_profile and conservative_profile.active)
    maintenance_kcal = round(tdee_kcal)

    if primary_objective == "weight_loss":
        if bmi < 18.5:
            raw_kcal = maintenance_kcal
            adjustments.append(
                "Weight-loss deficit blocked because BMI is below 18.5; set to maintenance intake."
            )
        elif conservative_profile and conservative_profile.block_deficit:
            raw_kcal = maintenance_kcal
            adjustments.append(
                "Weight-loss deficit blocked under Conservative Mode safety screening; set to maintenance intake."
            )
        else:
            deficit = min(400, weekly_cap_kcal)
            if deficit < 400:
                adjustments.append(
                    f"Deficit capped at {deficit} kcal/day to stay within <= {MAX_WEEKLY_LOSS_PCT_BW}% body weight/week."
                )
            if conservative_active and conservative_profile is not None:
                capped = min(deficit, conservative_profile.max_deficit_kcal)
                if capped < deficit:
                    deficit = capped
                    adjustments.append(
                        f"Conservative Mode capped daily calorie deficit at {deficit} kcal/day."
                    )
            raw_kcal = round(tdee_kcal - deficit)
    elif primary_objective == "weight_gain":
        raw_kcal = round(tdee_kcal + (200 if conservative_active else 350))
    elif primary_objective in _HYPERTROPHY_GOALS:
        raw_kcal = round(tdee_kcal + (150 if conservative_active else 250))
    else:
        raw_kcal = maintenance_kcal

    if raw_kcal < floor:
        raw_kcal = floor
        adjustments.append(
            f"Calorie target raised to minimum safe adult floor ({floor} kcal/day)."
        )

    is_south_asian = country.upper() in SOUTH_ASIAN_COUNTRIES
    if is_south_asian:
        range_min = max(floor, raw_kcal - max(75, round(raw_kcal * 0.06)))
        range_max = raw_kcal + max(75, round(raw_kcal * 0.04))
    else:
        range_min = max(floor, round(raw_kcal * 0.95))
        range_max = round(raw_kcal * 1.05)

    sources = _default_envelope_sources()
    if conservative_active and conservative_profile is not None:
        sources = list(dict.fromkeys(sources + conservative_profile.source_ids))
        for notice in conservative_profile.notices:
            if notice not in adjustments:
                adjustments.append(notice)

    return CalorieEnvelopeResult(
        calorie_target_kcal=raw_kcal,
        calorie_range_min=min(range_min, raw_kcal),
        calorie_range_max=max(range_max, raw_kcal),
        safety_floor_kcal=floor,
        applied_delta_kcal=raw_kcal - maintenance_kcal,
        weekly_rate_cap_kcal=weekly_cap_kcal,
        conservative_mode=conservative_active,
        adjustments=adjustments,
        source_ids=sources,
    )
