"""Pydantic request schemas for Stage B2 meal planner, challenges, and supplement/fasting logs."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field


class MealPlanGenerateRequest(BaseModel):
    force_regenerate: bool = True
    dietary_pattern: Literal[
        "vegetarian", "eggitarian", "non_vegetarian", "vegan", "jain"
    ] | None = None
    budget_inr_per_day: int | None = Field(default=None, ge=50, le=5000)
    max_prep_minutes: int | None = Field(default=None, ge=5, le=180)


class MealPlanSwapRequest(BaseModel):
    item_id: str = Field(min_length=1, max_length=64)
    replacement_food_id: str | None = Field(default=None, max_length=64)
    replacement_recipe_id: str | None = Field(default=None, max_length=64)


class CleanPlateLogRequest(BaseModel):
    completed: bool = True
    note: str | None = Field(default=None, max_length=280)
    log_date: date | None = None


class SupplementFastingLogRequest(BaseModel):
    entry_kind: Literal["supplement", "fasting", "alcohol"]
    name: str = Field(min_length=1, max_length=160)
    dose_value: float | None = Field(default=None, gt=0, le=100000)
    dose_unit: str | None = Field(default=None, max_length=32)
    nutrients_json: dict[str, float] = Field(default_factory=dict)
    fasting_mode: Literal[
        "Navratri", "Ramadan", "Ekadashi", "Intermittent", "custom"
    ] | None = None
    standard_drinks: float | None = Field(default=None, gt=0, le=20)
    ethanol_g: float | None = Field(default=None, gt=0, le=300)
    volume_ml: float | None = Field(default=None, gt=0, le=5000)
    abv_pct: float | None = Field(default=None, ge=0.5, le=80)
