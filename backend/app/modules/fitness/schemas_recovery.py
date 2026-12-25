"""Pydantic schemas for REST sleep logs, readiness check-ins, recovery protocols, and planned rest."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class SleepLogCreateRequest(BaseModel):
    log_date: date | None = None
    bedtime_utc: datetime | None = None
    wake_time_utc: datetime | None = None
    duration_hours: float | None = Field(default=None, gt=0.0, le=24.0)
    quality_1_to_5: int = Field(default=3, ge=1, le=5)
    source: Literal["manual", "healthkit", "health_connect", "wearable"] = "manual"

    @model_validator(mode="after")
    def validate_sleep_window(self) -> "SleepLogCreateRequest":
        has_window = self.bedtime_utc is not None and self.wake_time_utc is not None
        if not has_window and self.duration_hours is None:
            raise ValueError("Provide duration_hours or both bedtime_utc and wake_time_utc.")
        return self


class ReadinessCheckinRequest(BaseModel):
    sleep_hours: float = Field(ge=0.0, le=24.0)
    soreness_1_to_5: int = Field(ge=1, le=5)
    stress_1_to_5: int = Field(ge=1, le=5)
    resting_hr_delta: int | None = Field(default=None, ge=-40, le=80)
    checkin_date: date | None = None


class RecoverySessionCreateRequest(BaseModel):
    protocol_key: str = Field(min_length=2, max_length=64)
    duration_minutes: int | None = Field(default=None, ge=1, le=180)
    note: str | None = Field(default=None, max_length=280)


class PlannedRecoveryDayRequest(BaseModel):
    note: str | None = Field(default=None, max_length=280)
