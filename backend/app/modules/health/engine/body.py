"""Deterministic BMI, regional screening cutoffs, WHtR, and qualitative body baselines."""

from dataclasses import dataclass, field

from app.modules.health.engine.constants import (
    FORMULA_VERSION,
    SOUTH_ASIAN_COUNTRIES,
    InvalidEngineInputError,
)


def _default_bmi_sources() -> list[str]:
    return ["who-bmi-asia-pacific-2000", "nice-whtr-2022", "icmr-nin-dgi-2024"]


def _default_qualitative_sources() -> list[str]:
    return ["who-bmi-asia-pacific-2000", "nice-whtr-2022", "bct-mhealth-2023"]


@dataclass(frozen=True, slots=True)
class BMIResult:
    """Deterministic body screening result with regional cutoffs and WHtR context."""

    bmi: float
    category: str
    standard_who_category: str
    regional_guidance: str
    waist_to_height_ratio: float | None
    safety_notes: list[str] = field(default_factory=list)
    formula_version: str = FORMULA_VERSION
    whtr_risk_band: str | None = None
    lean_mass_guard_triggered: bool = False
    source_ids: list[str] = field(default_factory=_default_bmi_sources)


@dataclass(frozen=True, slots=True)
class QualitativeBodyBaseline:
    """Non-numeric wellness baseline when weight or height metrics are skipped."""

    regional_context: str
    reason: str = "prefer_not_to_say"
    mode: str = "qualitative_no_numbers"
    guidance_notes: list[str] = field(default_factory=list)
    source_ids: list[str] = field(default_factory=_default_qualitative_sources)
    formula_version: str = FORMULA_VERSION


def _classify_who_bmi(bmi: float) -> str:
    if bmi < 18.5:
        return "underweight"
    if bmi < 25.0:
        return "normal"
    if bmi < 30.0:
        return "overweight"
    return "obese"


def _classify_south_asian_bmi(bmi: float) -> str:
    if bmi < 18.5:
        return "underweight"
    if bmi < 23.0:
        return "normal_asian_cutoff"
    if bmi < 25.0:
        return "overweight_asian_cutoff"
    return "obese_asian_cutoff"


def _classify_whtr(whtr: float) -> str:
    if whtr < 0.50:
        return "healthy"
    if whtr < 0.60:
        return "increased"
    return "high"


def calculate_bmi(
    *,
    weight_kg: float,
    height_cm: float,
    country: str = "IN",
    waist_cm: float | None = None,
    muscle_mass_kg: float | None = None,
    body_fat_pct: float | None = None,
) -> BMIResult:
    """Compute BMI, regional cutoff, WHtR band, and lean-mass guardrails."""
    if weight_kg <= 0:
        raise InvalidEngineInputError("weight_kg", "must be positive")
    if height_cm <= 0:
        raise InvalidEngineInputError("height_cm", "must be positive")

    height_m = height_cm / 100.0
    bmi = round(weight_kg / (height_m * height_m), 2)
    who_cat = _classify_who_bmi(bmi)

    if country.upper() in SOUTH_ASIAN_COUNTRIES:
        regional_cat = _classify_south_asian_bmi(bmi)
        regional_guidance = (
            "South Asian reference thresholds (18.5 / 23.0 / 25.0) applied alongside waist and body-composition context."
        )
    else:
        regional_cat = who_cat
        regional_guidance = "Standard WHO adult BMI reference thresholds applied."

    whtr = round(waist_cm / height_cm, 3) if waist_cm is not None and waist_cm > 0 else None
    whtr_band = _classify_whtr(whtr) if whtr is not None else None

    notes: list[str] = [
        "BMI is a screening indicator, not a complete measure of body composition or health."
    ]
    if whtr is not None and whtr >= 0.50:
        notes.append(
            "Waist-to-height ratio >= 0.50 suggests elevated central adiposity risk (NICE CG189 / Ashwell)."
        )

    lean_guard = (body_fat_pct is not None and body_fat_pct <= 16.0 and bmi >= 25.0) or (
        muscle_mass_kg is not None and (muscle_mass_kg / weight_kg) >= 0.45 and bmi >= 25.0
    )
    if lean_guard:
        notes.append(
            "Elevated BMI alongside high lean/muscle mass: do not treat BMI alone as a weight-loss trigger."
        )

    return BMIResult(
        bmi=bmi,
        category=regional_cat,
        standard_who_category=who_cat,
        regional_guidance=regional_guidance,
        waist_to_height_ratio=whtr,
        whtr_risk_band=whtr_band,
        lean_mass_guard_triggered=lean_guard,
        safety_notes=notes,
    )


def calculate_qualitative_body_baseline(
    country: str = "IN",
    reason: str = "prefer_not_to_say",
) -> QualitativeBodyBaseline:
    """Return a dignified qualitative baseline when body metrics are skipped."""
    is_south_asian = country.upper() in SOUTH_ASIAN_COUNTRIES
    context = (
        "South Asian wellness focus: prioritize regular movement, fibre-rich meals, and energy consistency without scale pressure."
        if is_south_asian
        else "General adult wellness focus: prioritize energy consistency, strength habits, and recovery without scale pressure."
    )
    return QualitativeBodyBaseline(
        regional_context=context,
        reason=reason,
        guidance_notes=[
            "Body weight and waist entries were skipped by choice; qualitative energy, movement, and sleep baselines remain active.",
            "You can add or update measurements anytime from Account Centre without losing progress.",
        ],
    )


def calculate_body_metrics_optional(
    *,
    weight_kg: float | None = None,
    height_cm: float | None = None,
    country: str = "IN",
    waist_cm: float | None = None,
    muscle_mass_kg: float | None = None,
    body_fat_pct: float | None = None,
    skip_reason: str = "prefer_not_to_say",
) -> BMIResult | QualitativeBodyBaseline:
    """Compute numeric BMI metrics when present, or a qualitative baseline when skipped."""
    if weight_kg is None or height_cm is None:
        return calculate_qualitative_body_baseline(country=country, reason=skip_reason)
    return calculate_bmi(
        weight_kg=weight_kg,
        height_cm=height_cm,
        country=country,
        waist_cm=waist_cm,
        muscle_mass_kg=muscle_mass_kg,
        body_fat_pct=body_fat_pct,
    )
