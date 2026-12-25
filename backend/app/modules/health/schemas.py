"""Pydantic schemas for Health Calculations, Measurements, Goals, Screening, and Aura Plan."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class BMICalcRequest(BaseModel):
    weight_kg: float = Field(gt=20, lt=400)
    height_cm: float = Field(gt=80, lt=260)
    country: str = "IN"
    waist_cm: float | None = Field(default=None, gt=30, lt=250)
    muscle_mass_kg: float | None = Field(default=None, gt=5, lt=200)
    body_fat_pct: float | None = Field(default=None, ge=3, le=70)


class BMRCalcRequest(BaseModel):
    weight_kg: float = Field(gt=20, lt=400)
    height_cm: float = Field(gt=80, lt=260)
    age_years: int = Field(ge=18, le=120)
    biological_sex: Literal["male", "female", "other", "prefer_not_to_say"] | None = None
    body_fat_pct: float | None = Field(default=None, ge=3, le=70)


class TDEECalcRequest(BaseModel):
    bmr_kcal: float = Field(gt=500, lt=6000)
    activity_level: Literal[
        "sedentary",
        "lightly_active",
        "moderately_active",
        "very_active",
        "extremely_active",
    ]


class MeasurementCreateRequest(BaseModel):
    weight_kg: float | None = Field(default=None, gt=20, lt=400)
    height_cm: float | None = Field(default=None, gt=80, lt=260)
    waist_cm: float | None = Field(default=None, gt=30, lt=250)
    body_fat_pct: float | None = Field(default=None, ge=3, le=70)
    muscle_mass_kg: float | None = Field(default=None, gt=5, lt=200)
    activity_level: Literal[
        "sedentary",
        "lightly_active",
        "moderately_active",
        "very_active",
        "extremely_active",
    ] = "moderately_active"
    is_clinical_measured: bool = False
    body_measurements: dict[str, float] = Field(default_factory=dict)
    skip_reason: str | None = Field(default=None, max_length=64)


class GoalCreateRequest(BaseModel):
    primary_objective: str = Field(min_length=2, max_length=64)
    secondary_objectives: list[str] = Field(default_factory=list)
    goal_weight_kg: float | None = Field(default=None, gt=25, lt=350)
    experience_level: Literal["beginner", "intermediate", "advanced"] = "beginner"


class GoalUpdateRequest(BaseModel):
    primary_objective: str | None = None
    secondary_objectives: list[str] | None = None
    goal_weight_kg: float | None = Field(default=None, gt=25, lt=350)
    experience_level: Literal["beginner", "intermediate", "advanced"] | None = None


class HealthOverviewResponse(BaseModel):
    formula_version: str
    latest_measurement: dict | None
    latest_metrics: dict | None
    active_goal: dict | None
    active_targets: dict | None
    disclaimer: str = (
        "All calculated indicators (BMI, BMR, TDEE, nutrition targets) are wellness estimates, not medical diagnoses."
    )


class ProgressWindowResponse(BaseModel):
    window_days: int
    records: list[dict]
    weight_delta_kg: float | None
    waist_delta_cm: float | None
    recorded_at_latest: datetime | None


class HealthScreeningRequest(BaseModel):
    parq_responses: dict[str, bool] = Field(default_factory=dict)
    parq_flagged: bool = False
    conditions: list[str] = Field(default_factory=list)
    medications: list[str] = Field(default_factory=list)
    pregnancy_or_breastfeeding: bool = False
    injuries: list[str] = Field(default_factory=list)
    ed_safeguard_flag: bool = False
    apply_no_numbers_suggestion: bool | None = None


class HealthScreeningResponse(BaseModel):
    user_id: str
    parq_responses: dict[str, bool]
    parq_flagged: bool
    conditions: list[str]
    medications: list[str]
    pregnancy_or_breastfeeding: bool
    injuries: list[str]
    ed_safeguard_flag: bool
    conservative_mode: bool
    conservative_reasons: list[str]
    needs_clinical_review: bool
    block_deficit: bool
    max_deficit_kcal: int
    max_protein_per_kg: float | None
    suggest_no_numbers: bool
    no_numbers_mode: bool
    notices: list[str]
    source_ids: list[str]
    updated_at: str | None


class AuraPlanResponse(BaseModel):
    formula_version: str
    engine_version: str
    is_custom_override: bool = False
    target_mode: Literal["recommended", "custom"] = "recommended"
    active_target: dict[str, Any] | None
    calorie_range: dict[str, Any] | None
    metrics: dict[str, Any] | None
    bmr_uncertainty_note: str | None
    conservative_mode: bool
    conservative_reasons: list[str]
    conservative_notices: list[str]
    needs_clinical_review: bool
    no_numbers_mode: bool
    hide_weight_trends: bool
    is_qualitative_baseline: bool
    explanations: dict[str, Any]
    screening: HealthScreeningResponse
    references: list[dict[str, Any]]
    non_diagnostic_notice: str = (
        "VITAL estimates are wellness guidance only, not medical diagnosis or treatment."
    )

