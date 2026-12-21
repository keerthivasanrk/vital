"""Pydantic schemas for Fitness Engine, Workouts, Calisthenics, Activities, and Daily Planner."""

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, Field


class WorkoutGenerateRequest(BaseModel):
    training_style: Literal["gym", "calisthenics", "home", "cardio", "yoga", "general_fitness"] | None = None
    weekly_days: int = Field(default=4, ge=1, le=7)
    session_minutes: int | None = Field(default=None, ge=15, le=180)
    calisthenics_baseline: dict[str, int] | None = None
    preview_only: bool = False
    confirm: bool | None = None


class SetLogInput(BaseModel):
    exercise_id: str | None = None
    exercise_name: str
    set_number: int = Field(ge=1, le=50)
    reps: int = Field(default=0, ge=0, le=500)
    weight_kg: float = Field(default=0.0, ge=0, le=1000)
    duration_seconds: int = Field(default=0, ge=0, le=7200)
    completed: bool = True


class WorkoutSessionUpdateRequest(BaseModel):
    status: Literal["scheduled", "in_progress", "completed", "rescheduled", "skipped", "cancelled"] | None = None
    planned_exercises: list[dict[str, Any]] | None = None
    switch_to_home: bool = False
    evidence_id: str | None = None
    sets: list[SetLogInput] | None = None


class ActivityLogRequest(BaseModel):
    activity_type: Literal["walking", "running", "cycling", "hydration", "yoga", "sleep", "cooking"]
    duration_minutes: int = Field(default=0, ge=0, le=1440)
    distance_km: float = Field(default=0.0, ge=0, le=500)
    steps: int = Field(default=0, ge=0, le=200000)
    hydration_ml: int = Field(default=0, ge=0, le=10000)
    gps_summary: dict[str, Any] = Field(default_factory=dict)
    sensor_supported: bool = False
    evidence_id: str | None = None


class RescheduleRequest(BaseModel):
    schedule_item_id: str
    action: Literal["reschedule", "shorter_session", "recovery_day", "update_weekly_plan"]
    new_time: str | None = None
    target_date: date | None = None
