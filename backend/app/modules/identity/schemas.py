"""Pydantic schemas for the Identity domain."""

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.database import validate_iana_timezone


class MissingIdentifierError(ValueError):
    """Raised when registration provides neither email nor phone."""

    def __init__(self) -> None:
        super().__init__("Either email or phone must be provided.")


class RegisterRequest(BaseModel):
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=32)
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=120)
    date_of_birth: date
    country: str = Field(default="IN", max_length=64)
    preferred_language: str = Field(default="en", max_length=16)
    timezone: str = Field(default="Asia/Kolkata", max_length=64)
    dpdp_health_consent: bool

    @field_validator("timezone")
    @classmethod
    def check_timezone(cls, value: str) -> str:
        """Require a valid IANA timezone identifier."""
        return validate_iana_timezone(value)

    @model_validator(mode="after")
    def validate_identifier(self) -> "RegisterRequest":
        if not self.email and not self.phone:
            raise MissingIdentifierError()
        return self


class LoginRequest(BaseModel):
    email: str | None = None
    phone: str | None = None
    password: str
    totp_code: str | None = Field(default=None, max_length=32)
    session_label: str | None = Field(default=None, max_length=80)
    platform: str | None = Field(default=None, max_length=24)


class MfaChallengeResponse(BaseModel):
    mfa_required: bool = True
    mfa_challenge_token: str
    factors: list[str]
    user_id: str
    role: str


class RefreshRequest(BaseModel):
    refresh_token: str


class TokenPairResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user_id: str
    role: str


class UserProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    username: str | None = Field(default=None, min_length=3, max_length=48)
    date_of_birth: date | None = None
    biological_sex: Literal["male", "female", "other", "prefer_not_to_say"] | None = None
    height_cm: float | None = Field(default=None, gt=80, lt=260)
    country: str | None = None
    location_city: str | None = None
    preferred_language: str | None = None
    timezone: str | None = None
    bio: str | None = Field(default=None, max_length=280)
    fitness_interests: list[str] | None = None
    highlighted_achievements: list[str] | None = None
    profile_theme: str | None = None

    @field_validator("timezone")
    @classmethod
    def check_optional_timezone(cls, value: str | None) -> str | None:
        """Validate optional IANA timezone update."""
        if value is None:
            return None
        return validate_iana_timezone(value)


class UserSettingsUpdate(BaseModel):
    default_post_visibility: Literal["public", "friends", "private"] | None = None
    allow_friend_requests: bool | None = None
    show_on_leaderboards: bool | None = None
    units_system: Literal["metric", "imperial"] | None = None
    is_private_account: bool | None = None
    allow_messages_from: Literal["everyone", "chasers", "friends", "none"] | None = None
    theme_preference: Literal["system", "dark", "light"] | None = None
    two_factor_enabled: bool | None = None
    reduced_motion: bool | None = None
    no_numbers_mode: bool | None = None
    hide_weight_trends: bool | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class UserPreferenceUpdate(BaseModel):
    wake_time: str | None = None
    sleep_time: str | None = None
    work_schedule: str | None = None
    preferred_workout_time: str | None = None
    available_workout_minutes: int | None = Field(default=None, ge=10, le=240)
    gym_available: bool | None = None
    home_equipment: list[str] | None = None
    food_preferences: list[str] | None = None
    dietary_restrictions: list[str] | None = None
    dietary_pattern: Literal["vegetarian", "eggitarian", "non_vegetarian", "vegan", "jain"] | None = None
    modalities: list[str] | None = None
    notification_tone: Literal["gentle", "direct", "quiet"] | None = None
    daily_reminder_cap: int | None = Field(default=None, ge=0, le=12)
    quiet_hours_start: str | None = None
    quiet_hours_end: str | None = None
    cooking_availability: str | None = None
    typical_meal_times: dict[str, str] | None = None
    approximate_food_budget_inr: int | None = Field(default=None, ge=0)
    training_preferences: dict[str, Any] | None = None


class OnboardingStageRequest(BaseModel):
    stage: int = Field(ge=1, le=13)
    step_key: str | None = Field(default=None, max_length=64)
    skipped: bool = False
    finalize: bool | None = None
    data: dict[str, Any] = Field(default_factory=dict)


class ConsentUpdateRequest(BaseModel):
    consent_type: str
    policy_version: str = "2025.1"
    granted: bool


class UserMeResponse(BaseModel):
    id: str
    email: str | None
    phone: str | None
    role: str
    is_adult_verified: bool
    onboarding_stage: int
    onboarding_completed: bool
    display_name: str
    username: str | None
    bio: str | None
    fitness_interests: list[str]
    highlighted_achievements: list[str]
    profile_theme: str
    date_of_birth: date | None
    biological_sex: str | None
    height_cm: float | None
    country: str
    location_city: str | None
    preferred_language: str
    timezone: str
    no_numbers_mode: bool = False
    hide_weight_trends: bool = False
    dietary_pattern: str | None = None
    modalities: list[str] = Field(default_factory=list)
    onboarding_draft: dict[str, Any] = Field(default_factory=dict)
    notification_tone: str = "gentle"
    daily_reminder_cap: int = 4
    quiet_hours_start: str = "22:30"
    quiet_hours_end: str = "07:00"
    created_at: datetime
