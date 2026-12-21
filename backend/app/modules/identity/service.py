"""Identity profile, preferences, settings, Account Centre, and service facade."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso
from app.core.errors import VitalAppError
from app.modules.identity.auth_service import (
    calculate_age_years,
    change_password,
    login_user,
    logout_all_sessions,
    logout_user,
    refresh_tokens,
    register_user,
)
from app.modules.identity.consents import (
    list_user_consents,
    require_health_consent,
    upsert_consent,
)
from app.modules.identity.models import (
    RefreshToken,
    User,
    UserConsent,
    UserPreference,
    UserProfile,
    UserSettings,
)
from app.modules.identity.onboarding import (
    register_onboarding_stage_handler,
    submit_onboarding_stage,
)
from app.modules.identity.schemas import UserPreferenceUpdate, UserProfileUpdate

__all__ = [
    "calculate_age_years",
    "change_password",
    "get_account_centre",
    "get_or_create_preferences",
    "list_user_consents",
    "login_user",
    "logout_all_sessions",
    "logout_user",
    "refresh_tokens",
    "register_onboarding_stage_handler",
    "register_user",
    "require_health_consent",
    "submit_onboarding_stage",
    "update_preferences",
    "update_profile",
    "update_settings",
    "upsert_consent",
]


def get_or_create_preferences(db: Session, user: User) -> UserPreference:
    """Return user's preferences row, creating a default row if missing."""
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if prefs is None:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    return prefs


def update_profile(db: Session, user: User, payload: UserProfileUpdate) -> UserProfile:
    """Update authenticated user's profile with 18+ age and unique handle validation."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    if not profile:
        raise VitalAppError(
            status_code=404,
            error_code="profile_not_found",
            title="Profile Not Found",
            detail="Profile not found.",
        )

    updates = payload.model_dump(exclude_unset=True)
    target_tz = str(updates.get("timezone") or profile.timezone)
    if (
        "date_of_birth" in updates
        and updates["date_of_birth"] is not None
        and calculate_age_years(updates["date_of_birth"], timezone_name=target_tz)
        < get_settings().minimum_adult_age
    ):
        raise VitalAppError(
            status_code=400,
            error_code="age_gate_blocked",
            title="Adult Age Requirement",
            detail="User must be 18+ years old.",
        )

    if "username" in updates and updates["username"] is not None:
        clean_handle = updates["username"].strip().lower()
        existing_handle = db.scalar(
            select(UserProfile).where(
                UserProfile.username == clean_handle, UserProfile.user_id != user.id
            )
        )
        if existing_handle:
            raise VitalAppError(
                status_code=409,
                error_code="username_taken",
                title="Username Unavailable",
                detail="Username already taken.",
            )
        updates["username"] = clean_handle

    for field, value in updates.items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile


def update_preferences(db: Session, user: User, payload: UserPreferenceUpdate) -> UserPreference:
    """Update user schedule, dietary, and training preferences."""
    prefs = get_or_create_preferences(db, user)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(prefs, field, value)
    db.commit()
    db.refresh(prefs)
    return prefs


def get_account_centre(db: Session, user: User) -> dict[str, Any]:
    """Return Account Centre summary: identity, settings, active sessions, and DPDP consents."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    if not settings:
        settings = UserSettings(user_id=user.id)
        db.add(settings)
        db.commit()
        db.refresh(settings)
    consents = db.scalars(select(UserConsent).where(UserConsent.user_id == user.id)).all()
    active_sessions = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)
        )
    ).all()
    return {
        "account": {
            "user_id": user.id,
            "email": user.email,
            "phone": user.phone,
            "username": profile.username if profile else None,
            "display_name": profile.display_name if profile else "",
            "created_at": format_utc_iso(user.created_at),
        },
        "settings": {
            "default_post_visibility": settings.default_post_visibility,
            "allow_friend_requests": settings.allow_friend_requests,
            "show_on_leaderboards": settings.show_on_leaderboards,
            "units_system": settings.units_system,
            "is_private_account": settings.is_private_account,
            "allow_messages_from": settings.allow_messages_from,
            "theme_preference": settings.theme_preference,
            "two_factor_enabled": settings.two_factor_enabled,
            "reduced_motion": settings.reduced_motion,
        },
        "security": {
            "active_sessions_count": len(active_sessions),
            "sessions": [
                {
                    "id": s.id,
                    "created_at": format_utc_iso(s.created_at),
                    "expires_at": format_utc_iso(s.expires_at),
                }
                for s in active_sessions[:10]
            ],
        },
        "consents": [
            {
                "consent_type": c.consent_type,
                "policy_version": c.policy_version,
                "granted": c.granted,
                "granted_at": format_utc_iso(c.granted_at),
                "revoked_at": format_utc_iso(c.revoked_at),
            }
            for c in consents
        ],
    }


def update_settings(db: Session, user: User, updates: dict[str, Any]) -> UserSettings:
    """Update user privacy, theme, and leaderboard settings."""
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    if not settings:
        settings = UserSettings(user_id=user.id)
        db.add(settings)
    for k, v in updates.items():
        if v is not None:
            setattr(settings, k, v)
    db.commit()
    db.refresh(settings)
    return settings
