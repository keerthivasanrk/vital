"""Deterministic structured 'Why this number?' explainers for Aura Plan cards."""

from dataclasses import dataclass
from typing import TypedDict

from app.modules.health.engine.body import (
    BMIResult,
    QualitativeBodyBaseline,
    calculate_qualitative_body_baseline,
)
from app.modules.health.engine.conservative import ConservativeProfile
from app.modules.health.engine.constants import FORMULA_VERSION, SOUTH_ASIAN_COUNTRIES
from app.modules.health.engine.energy import BMRResult, TDEEResult
from app.modules.health.engine.hydration_activity import (
    ActivitySleepTargetResult,
    HydrationTargetResult,
    calculate_activity_and_sleep_targets,
    calculate_hydration_target,
)
from app.modules.health.engine.nutrition import TargetResult


@dataclass(frozen=True, slots=True)
class TargetExplanation:
    """Audit-ready structured rationale powering 'Why this number?' bottom sheets."""

    key: str
    title: str
    value: float | int | str | None
    unit: str
    range: list[float | int] | None
    formula: str
    inputs: dict[str, float | int | str | bool | None]
    assumptions: list[str]
    source_ids: list[str]
    confidence: str
    conservative_adjustments: list[str]
    limitations: list[str]
    formula_version: str = FORMULA_VERSION


class AuraPlanExplanations(TypedDict):
    """Fixed 5-card explanation bundle for Aura Plan Reveal and Today overview."""

    calories: TargetExplanation
    protein_macros: TargetExplanation
    hydration: TargetExplanation
    activity_sleep: TargetExplanation
    body_context: TargetExplanation


def _hydration_card(
    hyd: HydrationTargetResult, *, conf: str, notices: list[str], hide_numbers: bool
) -> TargetExplanation:
    return TargetExplanation(
        key="hydration",
        title="Steady Daily Hydration" if hide_numbers else "Daily Hydration Target",
        value=None if hide_numbers else hyd.hydration_ml,
        unit="qualitative" if hide_numbers else "mL/day",
        range=None if hide_numbers else [1600, 4800],
        formula="35 mL/kg baseline bounded [1600, 4200] + climate/exercise modifiers (<= 4800 mL/d).",
        inputs={"no_numbers_mode": hide_numbers, "baseline_ml": None if hide_numbers else hyd.baseline_ml, "climate_adj_ml": hyd.climate_adjustment_ml, "exercise_adj_ml": hyd.exercise_adjustment_ml},
        assumptions=["Includes ~80% fluid contribution from beverages per EFSA guidance."],
        source_ids=hyd.source_ids,
        confidence=conf,
        conservative_adjustments=hyd.notes + notices,
        limitations=[hyd.eah_caution_note],
    )


def _activity_sleep_card(
    act: ActivitySleepTargetResult, *, conf: str, notices: list[str], qualitative_value: bool
) -> TargetExplanation:
    val: str | int = (
        f"{act.weekly_aerobic_min_minutes}+ min/wk | {act.sleep_min_hours}-{act.sleep_max_hours} h"
        if qualitative_value
        else act.daily_steps_target
    )
    return TargetExplanation(
        key="activity_sleep",
        title="Movement & Rest Rhythm" if qualitative_value else "Movement & Sleep Targets",
        value=val,
        unit="weekly_habits" if qualitative_value else "steps/day",
        range=[act.weekly_aerobic_min_minutes, act.weekly_aerobic_target_minutes],
        formula="WHO 2020 (150-300 min aerobic, >= 2 strength days) + AASM (7-9 h nightly sleep).",
        inputs={"strength_days": act.weekly_strength_days, "sleep_min_h": act.sleep_min_hours, "sleep_max_h": act.sleep_max_hours, "conservative_mode": act.conservative_mode},
        assumptions=act.guidance_notes,
        source_ids=act.source_ids,
        confidence=conf,
        conservative_adjustments=notices if act.conservative_mode else [],
        limitations=["Adapt daily intensity to soreness, sleep, and medical clearance."],
    )


def build_qualitative_explanations(
    *,
    reason: str = "no_numbers_mode",
    country: str = "IN",
    hydration_result: HydrationTargetResult | None = None,
    activity_sleep_result: ActivitySleepTargetResult | None = None,
    conservative_profile: ConservativeProfile | None = None,
) -> AuraPlanExplanations:
    """Build non-numeric habit explainers when No-Numbers Mode or metric skip is active."""
    conservative_active = bool(conservative_profile and conservative_profile.active)
    hyd = hydration_result or calculate_hydration_target(None, conservative_profile=conservative_profile)
    act = activity_sleep_result or calculate_activity_and_sleep_targets(is_conservative=conservative_active)
    body_base = calculate_qualitative_body_baseline(country=country, reason=reason)
    notices = list(conservative_profile.notices) if conservative_profile else []
    conf = "conservative_clinical_review" if conservative_active else "qualitative_no_numbers"
    protein_notices = (
        [conservative_profile.protein_note]
        if conservative_profile and conservative_profile.protein_note
        else notices
    )
    return {
        "calories": TargetExplanation(
            key="calories", title="Balanced Energy Rhythm", value=None, unit="qualitative", range=None,
            formula="Balanced meal composition and hunger-satiety pacing (numeric kcal hidden).",
            inputs={"no_numbers_mode": True, "reason": reason, "conservative_mode": conservative_active},
            assumptions=["Prioritizes consistent meals, protein at each meal, and >= 25 g fibre without calorie counting."],
            source_ids=["icmr-nin-dgi-2024", "bct-mhealth-2023"], confidence=conf,
            conservative_adjustments=notices,
            limitations=["Quantitative calorie range stays hidden until you enable numeric targets."],
        ),
        "protein_macros": TargetExplanation(
            key="protein_macros", title="Nourishing Plate Portions", value=None, unit="qualitative", range=None,
            formula="Include a protein source, whole grains, and colourful vegetables per meal (numeric macros hidden).",
            inputs={"no_numbers_mode": True, "conservative_mode": conservative_active},
            assumptions=["Supports satiety and lean tissue preservation without gram tracking."],
            source_ids=["icmr-nin-dgi-2024", "issn-protein-2017"], confidence=conf,
            conservative_adjustments=protein_notices,
            limitations=["Food-log nutrient estimates do not diagnose deficiencies."],
        ),
        "hydration": _hydration_card(hyd, conf=conf, notices=notices, hide_numbers=reason == "no_numbers_mode"),
        "activity_sleep": _activity_sleep_card(act, conf=conf, notices=notices, qualitative_value=True),
        "body_context": TargetExplanation(
            key="body_context", title="Body Metrics Optional", value=None, unit="qualitative", range=None,
            formula="Non-scale health habits centered on energy, mobility, and recovery.",
            inputs={"country": country.upper(), "reason": reason},
            assumptions=[body_base.regional_context], source_ids=body_base.source_ids,
            confidence="qualitative_no_numbers", conservative_adjustments=notices,
            limitations=body_base.guidance_notes,
        ),
    }


def build_aura_plan_explanations(
    *,
    bmi_result: BMIResult | QualitativeBodyBaseline,
    bmr_result: BMRResult | None = None,
    tdee_result: TDEEResult | None = None,
    target_result: TargetResult | None = None,
    hydration_result: HydrationTargetResult | None = None,
    activity_sleep_result: ActivitySleepTargetResult | None = None,
    conservative_profile: ConservativeProfile | None = None,
    no_numbers_mode: bool = False,
    country: str = "IN",
) -> AuraPlanExplanations:
    """Build structured explainers for calories, macros, hydration, activity, and body."""
    if (
        no_numbers_mode
        or isinstance(bmi_result, QualitativeBodyBaseline)
        or bmr_result is None
        or tdee_result is None
        or target_result is None
    ):
        return build_qualitative_explanations(
            reason="no_numbers_mode" if no_numbers_mode else "prefer_not_to_say",
            country=country,
            hydration_result=hydration_result,
            activity_sleep_result=activity_sleep_result,
            conservative_profile=conservative_profile,
        )

    hyd = hydration_result or HydrationTargetResult(
        hydration_ml=target_result.hydration_ml, baseline_ml=target_result.hydration_ml,
        climate_adjustment_ml=0, exercise_adjustment_ml=0,
        eah_caution_note="Avoid drinking more than ~800 mL per hour during exercise.",
    )
    act = activity_sleep_result or calculate_activity_and_sleep_targets(
        is_conservative=target_result.conservative_mode
    )
    conf = "conservative_clinical_review" if target_result.conservative_mode else "estimated_predictive"
    cons_notes = list(target_result.safety_adjustments)
    south_asian = country.upper() in SOUTH_ASIAN_COUNTRIES
    return {
        "calories": TargetExplanation(
            key="calories", title="Daily Energy Range", value=target_result.calorie_target_kcal, unit="kcal/day",
            range=[target_result.calorie_range_min, target_result.calorie_range_max],
            formula=f"{bmr_result.equation} ({bmr_result.bmr_kcal} kcal) * {tdee_result.activity_factor} PAL -> guarded goal envelope",
            inputs={"bmr_kcal": bmr_result.bmr_kcal, "activity_factor": tdee_result.activity_factor, "tdee_kcal": tdee_result.tdee_kcal, "south_asian_calibration": south_asian},
            assumptions=[bmr_result.bmr_uncertainty_note or "Predictive equation baseline."],
            source_ids=list(dict.fromkeys(bmr_result.source_ids + target_result.source_ids)),
            confidence=conf, conservative_adjustments=cons_notes,
            limitations=["Predictive BMR/TDEE equations estimate averages; real-world energy varies +/-10%."],
        ),
        "protein_macros": TargetExplanation(
            key="protein_macros", title="Protein & Macro Balance", value=target_result.protein_g, unit="g/day",
            range=[round(target_result.protein_g * 0.9), round(target_result.protein_g * 1.1)],
            formula="ISSN weight-scaled protein + 22-27% fat + remaining carbs + ICMR-NIN fibre >= 25 g",
            inputs={"protein_g": target_result.protein_g, "carbs_g": target_result.carbs_g, "fat_g": target_result.fat_g, "fibre_g": target_result.fibre_g, "added_sugar_max_g": target_result.added_sugar_max_g, "sodium_max_mg": target_result.sodium_max_mg},
            assumptions=["Fibre >= 25 g/d, free sugars < 5% energy, saturated fat < 7% energy, sodium < 2000 mg/d."],
            source_ids=["issn-protein-2017", "icmr-nin-dgi-2024", "icmr-nin-rda-2024"],
            confidence=conf, conservative_adjustments=cons_notes,
            limitations=["Single-day food logs do not diagnose nutrient deficiencies."],
        ),
        "hydration": _hydration_card(hyd, conf=conf, notices=cons_notes, hide_numbers=False),
        "activity_sleep": _activity_sleep_card(act, conf=conf, notices=cons_notes, qualitative_value=False),
        "body_context": TargetExplanation(
            key="body_context", title="Body Screening Context", value=bmi_result.bmi, unit="kg/m^2",
            range=[18.5, 22.9] if south_asian else [18.5, 24.9],
            formula="BMI = weight_kg / height_m^2 paired with WHtR = waist_cm / height_cm (< 0.50 target)",
            inputs={"bmi": bmi_result.bmi, "category": bmi_result.category, "whtr": bmi_result.waist_to_height_ratio, "lean_mass_guard": bmi_result.lean_mass_guard_triggered},
            assumptions=[bmi_result.regional_guidance], source_ids=bmi_result.source_ids,
            confidence="guideline_baseline", conservative_adjustments=bmi_result.safety_notes,
            limitations=["BMI is a screening metric and cannot distinguish fat mass from muscle mass alone."],
        ),
    }
