"""Pydantic v2 schemas and compliance validators for the Ethical Coach Marketplace."""

from __future__ import annotations

import re
from typing import Any, Final, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

OfferType = Literal["coach_pass", "crew", "blueprint", "sprint", "session"]
BillingRail = Literal["revenuecat_iap", "razorpay_route", "razorpay_subscriptions", "google_play_ucb"]
ConsentScope = Literal["meals", "workouts", "measurements", "checkins"]

OFFER_TYPES: Final[tuple[str, ...]] = ("coach_pass", "crew", "blueprint", "sprint", "session")
BILLING_RAILS: Final[tuple[str, ...]] = ("revenuecat_iap", "razorpay_route", "razorpay_subscriptions", "google_play_ucb")
MNT_KEYWORDS: Final[frozenset[str]] = frozenset(
    {"medical_nutrition_therapy", "clinical_nutrition", "therapeutic", "mnt", "clinical_dietetics"}
)
PAN_REGEX: Final[re.Pattern[str]] = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
GSTIN_REGEX: Final[re.Pattern[str]] = re.compile(r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")
BANNED_SUPPLEMENT_RE: Final[re.Pattern[str]] = re.compile(
    r"(?i)\b(?:supplements?|steroids?|fat[\s-]?burners?|sarms?|anabolics?|prohormones?|"
    r"testosterone\s+boosters?|weight[\s-]?loss\s+pills?|slimming\s+pills?)\b"
)


class MarketplaceValidationError(ValueError):
    """Typed boundary validation error converted by Pydantic into HTTP 422."""

    def __init__(self, code: str, message: str) -> None:
        self.code = code
        super().__init__(message)


def has_banned_supplement_terms(*values: str) -> bool:
    """Return True if any provided string advertises banned supplements or PEDs."""
    return any(bool(BANNED_SUPPLEMENT_RE.search(val or "")) for val in values)


class CoachCredentialInput(BaseModel):
    model_config = ConfigDict(frozen=True)

    credential_type: str = Field(min_length=2, max_length=48)
    title: str = Field(min_length=2, max_length=160)
    issuer: str = Field(min_length=2, max_length=160)
    credential_number: str | None = Field(default=None, max_length=80)
    issued_year: int | None = Field(default=None, ge=1960, le=2035)
    document_storage_key: str | None = Field(default=None, max_length=255)


class CoachApplyRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    display_name: str = Field(min_length=2, max_length=120)
    legal_name: str = Field(min_length=2, max_length=160)
    slug: str | None = Field(default=None, min_length=2, max_length=64)
    headline: str = Field(default="", max_length=180)
    bio: str = Field(default="", max_length=2000)
    specialties: list[str] = Field(default_factory=list, max_length=12)
    languages: list[str] = Field(default_factory=lambda: ["en"], max_length=10)
    country: str = Field(default="IN", min_length=2, max_length=8)
    city: str | None = Field(default=None, max_length=80)
    pan_number: str | None = Field(default=None, min_length=10, max_length=10)
    gstin: str | None = Field(default=None, max_length=20)
    grievance_contact_email: str | None = Field(default=None, max_length=160)
    scope_acknowledged: bool = True
    zero_supplements_pledge: bool = True
    is_accepting_clients: bool = True
    credentials: list[CoachCredentialInput] = Field(default_factory=list, max_length=10)

    @field_validator("pan_number")
    @classmethod
    def validate_pan_format(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip().upper()
        if not PAN_REGEX.match(normalized):
            raise MarketplaceValidationError("invalid_pan_format", "PAN must match Indian 10-character format (e.g. ABCDE1234F).")
        return normalized

    @field_validator("gstin")
    @classmethod
    def validate_gstin_format(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip().upper()
        if normalized and not GSTIN_REGEX.match(normalized):
            raise MarketplaceValidationError("invalid_gstin_format", "Invalid 15-character GSTIN format.")
        return normalized or None

    @model_validator(mode="after")
    def validate_ethics_pledges(self) -> CoachApplyRequest:
        if not self.scope_acknowledged or not self.zero_supplements_pledge:
            raise MarketplaceValidationError("ethics_pledge_required", "Non-diagnostic scope acknowledgement and zero-supplements pledge are required.")
        if has_banned_supplement_terms(self.headline, self.bio, *self.specialties):
            raise MarketplaceValidationError("banned_supplement_terms", "Supplements, steroids, fat burners, and SARMs are prohibited on VITAL.")
        return self


class CoachCredentialUploadRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    credential_type: str = Field(min_length=2, max_length=48)
    title: str = Field(min_length=2, max_length=160)
    issuer: str = Field(min_length=2, max_length=160)
    credential_number: str | None = Field(default=None, max_length=80)
    issued_year: int | None = Field(default=None, ge=1960, le=2035)
    filename: str = Field(default="credential.pdf", min_length=3, max_length=120)
    content_base64: str | None = Field(default=None, min_length=4, max_length=5_000_000)


class OfferPriceInput(BaseModel):
    model_config = ConfigDict(frozen=True)

    billing_period: Literal["one_time", "weekly", "monthly", "program", "annual"] = "monthly"
    currency: str = Field(default="INR", min_length=3, max_length=8)
    amount_paise: int = Field(ge=100, le=50_000_000)
    tax_inclusive: bool = True


class OfferCreateRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    title: str = Field(min_length=3, max_length=160)
    offer_type: OfferType = "coach_pass"
    category: str | None = Field(default=None, max_length=32)
    specialty: str = Field(default="general_fitness", max_length=48)
    modality: str = Field(default="hybrid", max_length=32)
    tags: list[str] = Field(default_factory=list, max_length=12)
    summary: str = Field(default="", max_length=2000)
    deliverables: list[str] = Field(default_factory=list, max_length=20)
    refund_policy_summary: str = Field(default="7-day transparent cancellation before first check-in", min_length=5, max_length=320)
    duration_weeks: int = Field(default=4, ge=1, le=52)
    max_active_clients: int = Field(default=20, ge=1, le=500)
    billing_rail: BillingRail | None = None
    prices: list[OfferPriceInput] = Field(min_length=1, max_length=5)

    @model_validator(mode="after")
    def validate_zero_supplements(self) -> OfferCreateRequest:
        fields = [self.title, self.category or "", self.specialty, self.summary, self.refund_policy_summary, *self.tags, *self.deliverables]
        if has_banned_supplement_terms(*fields):
            raise MarketplaceValidationError("banned_supplement_offer", "Supplements, steroids, fat burners, and SARMs cannot be sold on VITAL.")
        return self


class EnrollmentCheckoutRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    offer_id: str = Field(min_length=1, max_length=64)
    offer_price_id: str | None = Field(default=None, max_length=64)
    billing_rail: BillingRail | None = None
    provider: Literal["sandbox", "razorpay", "revenuecat"] | None = None
    intake_answers: dict[str, Any] = Field(default_factory=dict)
    complete_now: bool | None = None
    complete_sandbox_now: bool | None = None


class ConsentGrantUpdateRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    granted: bool
    scopes: list[ConsentScope] = Field(default_factory=list, max_length=4)
    include_body_metrics: bool | None = None
    duration_days: int = Field(default=30, ge=1, le=365)


class ReviewCreateRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    enrollment_id: str = Field(min_length=1, max_length=64)
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1000)


class CoachProgramPushRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    title: str = Field(min_length=2, max_length=160)
    plan_kind: Literal["workout", "meal", "habit", "hybrid"] = "workout"
    plan_payload: dict[str, Any] = Field(default_factory=dict)
    note: str = Field(default="", max_length=1000)
    is_ai_assisted: bool = False


class CoachCheckInDraftRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    focus_area: Literal["overall", "workouts", "meals", "recovery"] = "overall"
    coach_prompt: str | None = Field(default=None, max_length=500)


class CoachMessageMetaRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    message_kind: Literal["check_in", "program_push", "vita_assist_draft", "feedback"] = "check_in"
    content: str = Field(min_length=1, max_length=2000)
    is_ai_assisted: bool = False
    coach_edited: bool = False
    inbox_message_id: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
