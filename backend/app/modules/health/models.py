"""SQLAlchemy models for the Health domain."""

from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONVariant, new_uuid, utcnow


class HealthMeasurement(Base):
    __tablename__ = "health_measurements"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    weight_kg: Mapped[float] = mapped_column(Float, nullable=False)
    height_cm: Mapped[float] = mapped_column(Float, nullable=False)
    waist_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    body_fat_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    muscle_mass_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    activity_level: Mapped[str] = mapped_column(String(32), nullable=False, default="moderately_active")
    measurement_source: Mapped[str] = mapped_column(String(32), nullable=False, default="self_reported")
    is_clinical_measured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    body_measurements: Mapped[dict[str, float]] = mapped_column(JSONVariant, nullable=False, default=dict)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class HealthMetric(Base):
    __tablename__ = "health_metrics"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_measurement_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    formula_version: Mapped[str] = mapped_column(String(32), nullable=False)
    bmi: Mapped[float] = mapped_column(Float, nullable=False)
    bmi_category: Mapped[str] = mapped_column(String(64), nullable=False)
    waist_to_height_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)
    bmr_kcal: Mapped[float] = mapped_column(Float, nullable=False)
    bmr_equation: Mapped[str] = mapped_column(String(64), nullable=False)
    tdee_kcal: Mapped[float] = mapped_column(Float, nullable=False)
    activity_factor: Mapped[float] = mapped_column(Float, nullable=False)
    safety_notes: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    is_estimated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    calculated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class UserGoal(Base):
    __tablename__ = "user_goals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    primary_objective: Mapped[str] = mapped_column(String(64), nullable=False)
    secondary_objectives: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    goal_weight_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    experience_level: Mapped[str] = mapped_column(String(32), nullable=False, default="beginner")
    conflict_resolution_notes: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class UserGoalHistory(Base):
    __tablename__ = "user_goal_history"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    goal_id: Mapped[str] = mapped_column(String(36), nullable=False)
    snapshot: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    archived_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class HealthTarget(Base):
    __tablename__ = "health_targets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    formula_version: Mapped[str] = mapped_column(String(32), nullable=False)
    calorie_target_kcal: Mapped[int] = mapped_column(Integer, nullable=False)
    protein_g: Mapped[int] = mapped_column(Integer, nullable=False)
    carbs_g: Mapped[int] = mapped_column(Integer, nullable=False)
    fat_g: Mapped[int] = mapped_column(Integer, nullable=False)
    fibre_g: Mapped[int] = mapped_column(Integer, nullable=False)
    hydration_ml: Mapped[int] = mapped_column(Integer, nullable=False, default=2500)
    daily_steps_target: Mapped[int] = mapped_column(Integer, nullable=False, default=8000)
    micronutrient_targets: Mapped[dict[str, float]] = mapped_column(JSONVariant, nullable=False, default=dict)
    safety_adjustments: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    calculated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class ProgressRecord(Base):
    __tablename__ = "progress_records"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    metric_name: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    metric_value: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)
    is_estimated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

