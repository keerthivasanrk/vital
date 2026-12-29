"""SQLAlchemy models for the Identity domain."""

from datetime import date, datetime
from typing import Any

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, JSONVariant, new_uuid, utcnow


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True, index=True)
    phone: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="user")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_adult_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    onboarding_stage: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    auth_provider: Mapped[str] = mapped_column(String(24), nullable=False, default="local")
    external_subject_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    failed_login_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    profile: Mapped["UserProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    preferences: Mapped["UserPreference | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    settings: Mapped["UserSettings | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    replaced_by_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    session_label: Mapped[str] = mapped_column(String(80), nullable=False, default="VITAL Session")
    platform: Mapped[str] = mapped_column(String(24), nullable=False, default="api")
    ip_prefix: Mapped[str | None] = mapped_column(String(48), nullable=True)
    user_agent_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    username: Mapped[str | None] = mapped_column(String(48), unique=True, nullable=True, index=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    biological_sex: Mapped[str | None] = mapped_column(String(16), nullable=True)
    height_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    country: Mapped[str] = mapped_column(String(64), nullable=False, default="IN")
    location_city: Mapped[str | None] = mapped_column(String(120), nullable=True)
    preferred_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="Asia/Kolkata")
    avatar_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    bio: Mapped[str | None] = mapped_column(String(280), nullable=True)
    fitness_interests: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    highlighted_achievements: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    profile_theme: Mapped[str] = mapped_column(String(32), nullable=False, default="vital_lime")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user: Mapped[User] = relationship(back_populates="profile")


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    wake_time: Mapped[str] = mapped_column(String(16), nullable=False, default="07:00")
    sleep_time: Mapped[str] = mapped_column(String(16), nullable=False, default="22:30")
    work_schedule: Mapped[str | None] = mapped_column(String(64), nullable=True)
    preferred_workout_time: Mapped[str] = mapped_column(String(16), nullable=False, default="18:00")
    available_workout_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=45)
    gym_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    home_equipment: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    food_preferences: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    dietary_restrictions: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    dietary_pattern: Mapped[str | None] = mapped_column(String(32), nullable=True)
    modalities: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    onboarding_draft: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    notification_tone: Mapped[str] = mapped_column(String(24), nullable=False, default="gentle")
    daily_reminder_cap: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    quiet_hours_start: Mapped[str] = mapped_column(String(16), nullable=False, default="22:30")
    quiet_hours_end: Mapped[str] = mapped_column(String(16), nullable=False, default="07:00")
    cooking_availability: Mapped[str] = mapped_column(String(32), nullable=False, default="moderate")
    typical_meal_times: Mapped[dict[str, str]] = mapped_column(
        JSONVariant,
        nullable=False,
        default=lambda: {"breakfast": "08:30", "lunch": "13:00", "snack": "16:30", "dinner": "20:30"},
    )
    approximate_food_budget_inr: Mapped[int | None] = mapped_column(Integer, nullable=True)
    training_preferences: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    vita_tone: Mapped[str] = mapped_column(String(24), nullable=False, default="gentle")
    vita_language: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    muted_insight_categories: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user: Mapped[User] = relationship(back_populates="preferences")


class UserSettings(Base):
    __tablename__ = "user_settings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    default_post_visibility: Mapped[str] = mapped_column(String(24), nullable=False, default="friends")
    allow_friend_requests: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    show_on_leaderboards: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    units_system: Mapped[str] = mapped_column(String(16), nullable=False, default="metric")
    is_private_account: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    allow_messages_from: Mapped[str] = mapped_column(String(24), nullable=False, default="chasers")
    theme_preference: Mapped[str] = mapped_column(String(16), nullable=False, default="system")
    two_factor_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    reduced_motion: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    no_numbers_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    hide_weight_trends: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    user: Mapped[User] = relationship(back_populates="settings")


class UserConsent(Base):
    __tablename__ = "user_consents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    consent_type: Mapped[str] = mapped_column(String(64), nullable=False)
    policy_version: Mapped[str] = mapped_column(String(32), nullable=False, default="2025.1")
    granted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class UserDevice(Base):
    __tablename__ = "user_devices"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    platform: Mapped[str] = mapped_column(String(24), nullable=False)
    push_token: Mapped[str | None] = mapped_column(String(255), nullable=True)
    health_provider: Mapped[str | None] = mapped_column(String(32), nullable=True)
    integrity_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    device_fingerprint_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    biometric_app_lock_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_revoked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

