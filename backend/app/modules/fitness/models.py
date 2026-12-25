"""SQLAlchemy models for the Fitness & Daily Health Management domain."""

from datetime import date, datetime
from typing import Any

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, JSONVariant, new_uuid, utcnow
from app.modules.fitness.models_recovery import (
    HydrationPreset,
    ReadinessCheckin,
    RecoverySession,
    SleepLog,
    WearableSyncEvent,
)

__all__ = [
    "ActivitySession",
    "DailyScheduleItem",
    "Exercise",
    "HydrationPreset",
    "PersonalRecord",
    "ReadinessCheckin",
    "RecoverySession",
    "SleepLog",
    "WearableSyncEvent",
    "WorkoutPlan",
    "WorkoutSession",
    "WorkoutSet",
]


class Exercise(Base):
    __tablename__ = "exercises"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    muscle_groups: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    difficulty: Mapped[str] = mapped_column(String(24), nullable=False, default="beginner")
    equipment: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    instructions: Mapped[str] = mapped_column(Text, nullable=False, default="")
    demonstration_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    suggested_sets: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    suggested_reps: Mapped[str] = mapped_column(String(32), nullable=False, default="8-12")
    rest_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=90)
    alternatives: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    restrictions: Mapped[str | None] = mapped_column(String(255), nullable=True)
    progression_chain: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    progression_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    setup_cues: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    common_mistakes: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    contraindications: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    pose_key: Mapped[str | None] = mapped_column(String(64), nullable=True)


class WorkoutPlan(Base):
    __tablename__ = "workout_plans"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    primary_objective: Mapped[str] = mapped_column(String(64), nullable=False)
    training_style: Mapped[str] = mapped_column(String(48), nullable=False)
    weekly_days: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    session_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=45)
    plan_structure: Mapped[list[dict[str, Any]]] = mapped_column(JSONVariant, nullable=False, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class WorkoutSession(Base):
    __tablename__ = "workout_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    plan_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    scheduled_date: Mapped[date] = mapped_column(Date, nullable=False, default=lambda: utcnow().date())
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    training_style: Mapped[str] = mapped_column(String(48), nullable=False, default="gym")
    planned_exercises: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONVariant, nullable=False, default=list
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="scheduled")
    evidence_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    session_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    perceived_rpe: Mapped[float | None] = mapped_column(Float, nullable=True)
    readiness_adjusted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_deload: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    sets: Mapped[list["WorkoutSet"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class WorkoutSet(Base):
    __tablename__ = "workout_sets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("workout_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    exercise_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    exercise_name: Mapped[str] = mapped_column(String(120), nullable=False)
    set_number: Mapped[int] = mapped_column(Integer, nullable=False)
    reps: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    weight_kg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    rpe: Mapped[float | None] = mapped_column(Float, nullable=True)
    rir: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_pr: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    session: Mapped[WorkoutSession] = relationship(back_populates="sets")


class ActivitySession(Base):
    __tablename__ = "activity_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    activity_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    distance_km: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    steps: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    hydration_ml: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    gps_summary: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    sensor_supported: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    evidence_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    beverage_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    hydration_factor: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    electrolytes_json: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    external_sync_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    sync_provider: Mapped[str | None] = mapped_column(String(32), nullable=True)
    note: Mapped[str | None] = mapped_column(String(280), nullable=True)


class PersonalRecord(Base):
    __tablename__ = "personal_records"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    exercise_name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    record_type: Mapped[str] = mapped_column(String(32), nullable=False, default="weight_kg")
    value: Mapped[float] = mapped_column(Float, nullable=False)
    previous_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    achieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class DailyScheduleItem(Base):
    __tablename__ = "daily_schedule_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    schedule_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    scheduled_time: Mapped[str] = mapped_column(String(16), nullable=False)
    activity_type: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    details: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=utcnow, onupdate=utcnow
    )

