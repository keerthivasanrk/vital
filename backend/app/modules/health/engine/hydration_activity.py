"""Hydration pacing with EAH safety bounds, WHO/AASM activity/sleep, and readiness."""

from dataclasses import dataclass, field

from app.modules.health.engine.conservative import ConservativeProfile
from app.modules.health.engine.constants import (
    AASM_SLEEP_MAX_H,
    AASM_SLEEP_MIN_H,
    EAH_HOURLY_CLEARANCE_WARN_ML,
    FORMULA_VERSION,
    MAX_BOUNDED_HYDRATION_ML,
    MAX_DAILY_HYDRATION_ML,
    SAFE_HYDRATION_MIN_ML,
    WHO_AEROBIC_MIN_MINUTES,
    WHO_AEROBIC_TARGET_MINUTES,
    WHO_STRENGTH_DAYS,
    InvalidEngineInputError,
)


def _default_hydration_sources() -> list[str]:
    return ["efsa-water-2010", "icmr-nin-dgi-2024"]


def _default_activity_sources() -> list[str]:
    return ["who-pa-2020", "acsm-rt-2026", "aasm-sleep-2015"]


def _default_readiness_sources() -> list[str]:
    return ["aasm-sleep-2015", "acsm-rt-2026", "bct-mhealth-2023"]


@dataclass(frozen=True, slots=True)
class HydrationTargetResult:
    """Daily fluid baseline with climate/workout scaling and EAH hourly pacing warning."""

    hydration_ml: int
    baseline_ml: int
    climate_adjustment_ml: int
    exercise_adjustment_ml: int
    eah_caution_note: str
    hourly_clearance_cap_ml: int = EAH_HOURLY_CLEARANCE_WARN_ML
    notes: list[str] = field(default_factory=list)
    source_ids: list[str] = field(default_factory=_default_hydration_sources)
    formula_version: str = FORMULA_VERSION


@dataclass(frozen=True, slots=True)
class ActivitySleepTargetResult:
    """WHO aerobic/strength weekly movement and AASM adult sleep window targets."""

    weekly_aerobic_min_minutes: int
    weekly_aerobic_target_minutes: int
    weekly_strength_days: int
    daily_steps_target: int
    sleep_min_hours: float
    sleep_max_hours: float
    conservative_mode: bool
    guidance_notes: list[str] = field(default_factory=list)
    source_ids: list[str] = field(default_factory=_default_activity_sources)
    formula_version: str = FORMULA_VERSION


@dataclass(frozen=True, slots=True)
class ReadinessResult:
    """Transparent rule-based readiness check with visible component weights."""

    score: int
    band: str
    weights: dict[str, float]
    inputs: dict[str, float | int | None]
    recommendation: str
    source_ids: list[str] = field(default_factory=_default_readiness_sources)
    formula_version: str = FORMULA_VERSION


def calculate_hydration_target(
    weight_kg: float | None,
    hot_climate: bool = False,
    exercise_minutes: int = 0,
    conservative_profile: ConservativeProfile | None = None,
) -> HydrationTargetResult:
    """Compute bounded daily fluid intake with kidney-clearance EAH pacing caution."""
    if weight_kg is not None and weight_kg <= 0:
        raise InvalidEngineInputError("weight_kg", "must be positive when provided")
    if exercise_minutes < 0:
        raise InvalidEngineInputError("exercise_minutes", "cannot be negative")

    notes: list[str] = []
    if weight_kg is None:
        baseline_ml = 2000
        notes.append("Using conservative 2000 mL adult beverage baseline because weight was skipped.")
    else:
        baseline_ml = max(SAFE_HYDRATION_MIN_ML, min(MAX_DAILY_HYDRATION_ML, round(weight_kg * 35.0)))

    climate_adj = 350 if hot_climate else 0
    exercise_adj = min(900, round((exercise_minutes / 30.0) * 250.0)) if exercise_minutes > 0 else 0
    total = max(SAFE_HYDRATION_MIN_ML, min(MAX_BOUNDED_HYDRATION_ML, baseline_ml + climate_adj + exercise_adj))

    if conservative_profile is not None and (
        "kidney_renal" in conservative_profile.triggers
        or conservative_profile.max_protein_per_kg is not None
    ):
        total = max(SAFE_HYDRATION_MIN_ML, min(total, 2500))
        notes.append(
            "Renal/medical context active: hydration target capped conservatively; follow clinician fluid guidance."
        )

    eah_note = (
        f"Avoid drinking more than ~{EAH_HOURLY_CLEARANCE_WARN_ML} mL per hour during exercise; steady sipping prevents exercise-associated hyponatremia."
    )
    return HydrationTargetResult(
        hydration_ml=total,
        baseline_ml=baseline_ml,
        climate_adjustment_ml=climate_adj,
        exercise_adjustment_ml=exercise_adj,
        eah_caution_note=eah_note,
        notes=notes,
    )


def calculate_activity_and_sleep_targets(
    is_conservative: bool = False,
    goal: str = "general_fitness",
) -> ActivitySleepTargetResult:
    """Compute WHO 2020 movement, ACSM resistance days, and AASM 7-9h sleep baseline."""
    steps = 10000 if goal in {"weight_loss", "walking", "general_fitness"} else 8000
    aerobic_target = WHO_AEROBIC_TARGET_MINUTES
    notes = [
        "WHO 2020 adults guideline: 150-300 min/week moderate aerobic movement (or 75-150 min vigorous) plus >= 2 strength days.",
        "AASM consensus: 7-9 hours of regular nightly sleep supports metabolic and neuromuscular recovery.",
    ]
    if is_conservative:
        steps = 7000
        aerobic_target = 210
        notes.append(
            "Conservative Mode active: start with gentle low-impact movement and stop immediately on dizziness or pain."
        )

    return ActivitySleepTargetResult(
        weekly_aerobic_min_minutes=WHO_AEROBIC_MIN_MINUTES,
        weekly_aerobic_target_minutes=aerobic_target,
        weekly_strength_days=WHO_STRENGTH_DAYS,
        daily_steps_target=steps,
        sleep_min_hours=AASM_SLEEP_MIN_H,
        sleep_max_hours=AASM_SLEEP_MAX_H,
        conservative_mode=is_conservative,
        guidance_notes=notes,
    )


def calculate_readiness_score(
    sleep_hours: float,
    soreness_1_to_5: int,
    stress_1_to_5: int,
    resting_hr_delta: int | None = None,
) -> ReadinessResult:
    """Compute a transparent, rule-weighted readiness score (never an opaque black box)."""
    if not (0.0 <= sleep_hours <= 24.0):
        raise InvalidEngineInputError("sleep_hours", "must be between 0 and 24")
    if not (1 <= soreness_1_to_5 <= 5):
        raise InvalidEngineInputError("soreness_1_to_5", "must be between 1 and 5")
    if not (1 <= stress_1_to_5 <= 5):
        raise InvalidEngineInputError("stress_1_to_5", "must be between 1 and 5")

    if sleep_hours < AASM_SLEEP_MIN_H:
        sleep_sub = (sleep_hours / AASM_SLEEP_MIN_H) * 100.0
    elif sleep_hours <= 9.5:
        sleep_sub = 100.0
    else:
        sleep_sub = 90.0

    soreness_sub = ((5 - soreness_1_to_5) / 4.0) * 100.0
    stress_sub = ((5 - stress_1_to_5) / 4.0) * 100.0

    if resting_hr_delta is not None:
        hr_sub = 100.0 if resting_hr_delta <= 0 else max(0.0, 100.0 - (resting_hr_delta * 8.0))
        weights: dict[str, float] = {
            "sleep": 0.45,
            "soreness": 0.25,
            "stress": 0.20,
            "resting_hr_delta": 0.10,
        }
        raw_score = (
            sleep_sub * weights["sleep"]
            + soreness_sub * weights["soreness"]
            + stress_sub * weights["stress"]
            + hr_sub * weights["resting_hr_delta"]
        )
    else:
        weights = {"sleep": 0.45, "soreness": 0.25, "stress": 0.30}
        raw_score = (
            sleep_sub * weights["sleep"]
            + soreness_sub * weights["soreness"]
            + stress_sub * weights["stress"]
        )

    score = max(0, min(100, round(raw_score)))
    if score < 45:
        band = "recover"
        rec = "Prioritize light mobility, hydration, and earlier rest today."
    elif score < 75:
        band = "steady"
        rec = "Proceed with your planned session at moderate controlled effort."
    else:
        band = "primed"
        rec = "Well-recovered for planned progressive training."

    return ReadinessResult(
        score=score,
        band=band,
        weights=weights,
        inputs={
            "sleep_hours": sleep_hours,
            "soreness_1_to_5": soreness_1_to_5,
            "stress_1_to_5": stress_1_to_5,
            "resting_hr_delta": resting_hr_delta,
        },
        recommendation=rec,
    )
