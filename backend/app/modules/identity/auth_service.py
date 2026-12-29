"""User registration, 18+ age verification, and auth facade re-exports."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import InvalidTimezoneError, utcnow, validate_iana_timezone
from app.core.errors import VitalAppError
from app.core.outbox import emit_event, record_audit
from app.core.security import hash_password
from app.modules.identity.models import (
    User,
    UserConsent,
    UserPreference,
    UserProfile,
    UserSettings,
)
from app.modules.identity.schemas import RegisterRequest, TokenPairResponse
from app.modules.identity.token_service import (
    SessionMetadata,
    change_password,
    extract_session_metadata,
    issue_token_pair,
    login_user,
    logout_all_sessions,
    logout_user,
    refresh_tokens,
)

__all__ = [
    "calculate_age_years",
    "change_password",
    "extract_session_metadata",
    "login_user",
    "logout_all_sessions",
    "logout_user",
    "refresh_tokens",
    "register_user",
]


def calculate_age_years(
    dob: date,
    today: date | None = None,
    timezone_name: str = "UTC",
) -> int:
    """Compute whole age in years using explicit reference date or the user's IANA local date."""
    if today is not None:
        ref = today
    else:
        try:
            tz = ZoneInfo(validate_iana_timezone(timezone_name))
            ref = datetime.now(tz).date()
        except InvalidTimezoneError:
            ref = utcnow().date()
    return ref.year - dob.year - ((ref.month, ref.day) < (dob.month, dob.day))


def register_user(
    db: Session, payload: RegisterRequest, *, session_meta: SessionMetadata | None = None
) -> TokenPairResponse:
    """Register an adult user (18+) with explicit DPDP health-processing consent."""
    settings = get_settings()
    if not payload.dpdp_health_consent:
        raise VitalAppError(
            status_code=400,
            error_code="dpdp_consent_required",
            title="DPDP Consent Required",
            detail="Explicit DPDP health-data processing consent is required to create a VITAL account.",
        )

    age = calculate_age_years(payload.date_of_birth, timezone_name=payload.timezone)
    if age < settings.minimum_adult_age:
        raise VitalAppError(
            status_code=400,
            error_code="age_gate_blocked",
            title="Adult Age Requirement",
            detail=(
                f"VITAL personalized health calculations are currently available for adults aged "
                f"{settings.minimum_adult_age}+."
            ),
        )

    if payload.email and db.scalar(select(User).where(User.email == payload.email.lower())):
        raise VitalAppError(
            status_code=409,
            error_code="email_already_registered",
            title="Email Already Registered",
            detail="Email already registered.",
        )
    if payload.phone and db.scalar(select(User).where(User.phone == payload.phone)):
        raise VitalAppError(
            status_code=409,
            error_code="phone_already_registered",
            title="Phone Already Registered",
            detail="Phone already registered.",
        )

    user = User(
        email=payload.email.lower() if payload.email else None,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        is_adult_verified=True,
        onboarding_stage=1,
    )
    db.add(user)
    db.flush()

    base_handle = "".join(c for c in payload.display_name.lower() if c.isalnum())[:12] or "vital"
    profile = UserProfile(
        user_id=user.id,
        display_name=payload.display_name,
        username=f"{base_handle}_{user.id[:4]}",
        date_of_birth=payload.date_of_birth,
        country=payload.country,
        preferred_language=payload.preferred_language,
        timezone=payload.timezone,
    )
    preferences = UserPreference(user_id=user.id)
    user_settings = UserSettings(user_id=user.id)
    consent = UserConsent(
        user_id=user.id,
        consent_type="health_data_processing",
        policy_version="2025.1",
        granted=True,
    )
    db.add_all([profile, preferences, user_settings, consent])

    emit_event(
        db,
        event_type="USER_REGISTERED",
        aggregate_type="user",
        aggregate_id=user.id,
        payload={"country": payload.country, "language": payload.preferred_language},
    )
    record_audit(
        db,
        actor_user_id=user.id,
        action="USER_REGISTERED",
        target_type="user",
        target_id=user.id,
        details={"timezone": payload.timezone, "dpdp_health_consent": True},
    )
    tokens = issue_token_pair(db, user, session_meta=session_meta)
    db.commit()
    return tokens
