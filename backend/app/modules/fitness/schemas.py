"""Pydantic schemas for Fitness Engine, Workouts, Calisthenics, Activities, Wearable Sync, and Planner."""

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

TrainingStyle = Literal[
    "gym",
    "calisthenics",
    "home",
    "cardio",
    "yoga",
    "general_fitness",
    "running",
    "cycling",
    "walking",
    "mobility",
    "sports",
]


class WorkoutGenerateRequest(BaseModel):
    training_style: TrainingStyle | None = None
    weekly_days: int = Field(default=4, ge=1, le=7)
    session_minutes: int | None = Field(default=None, ge=15, le=180)
    calisthenics_baseline: dict[str, int] | None = None
    week_number: int = Field(default=1, ge=1, le=52)
    is_deload: bool | None = None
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
    rpe: float | None = Field(default=None, ge=1, le=10)
    rir: int | None = Field(default=None, ge=0, le=10)


class WorkoutSessionUpdateRequest(BaseModel):
    status: Literal[
        "scheduled", "in_progress", "completed", "rescheduled", "skipped", "cancelled"
    ] | None = None
    planned_exercises: list[dict[str, Any]] | None = None
    switch_to_home: bool = False
    evidence_id: str | None = None
    sets: list[SetLogInput] | None = None
    session_notes: str | None = Field(default=None, max_length=2000)
    perceived_rpe: float | None = Field(default=None, ge=1, le=10)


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


class WearableSyncItem(BaseModel):
    external_id: str = Field(min_length=1, max_length=128)
    data_kind: Literal["workout", "running", "cycling", "walking", "hydration", "sleep", "steps"]
    recorded_at: datetime | None = None
    duration_minutes: int = Field(default=0, ge=0, le=1440)
    distance_km: float = Field(default=0.0, ge=0, le=500)
    steps: int = Field(default=0, ge=0, le=200000)
    hydration_ml: int = Field(default=0, ge=0, le=10000)
    sleep_hours: float | None = Field(default=None, gt=0.0, le=24.0)
    bedtime_utc: datetime | None = None
    wake_time_utc: datetime | None = None
    quality_1_to_5: int = Field(default=3, ge=1, le=5)
    log_date: date | None = None
    note: str | None = Field(default=None, max_length=280)
    gps_summary: dict[str, Any] = Field(default_factory=dict)


class WearableSyncRequest(BaseModel):
    provider: Literal["apple_health", "health_connect", "manual_bridge"]
    items: list[WearableSyncItem] = Field(default_factory=list, max_length=100)
