"""API routes for Authentication, Profiles, Preferences, Onboarding, and DPDP Consents."""

from typing import Any

from fastapi import APIRouter, Depends, Header, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, get_db
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.core.rate_limit import client_rate_identifier, enforce_rate_limit
from app.modules.identity import schemas as id_schemas
from app.modules.identity import service
from app.modules.identity.models import User, UserPreference, UserProfile, UserSettings

auth_router = APIRouter(prefix="/auth", tags=["auth"])
users_router = APIRouter(prefix="/users", tags=["users"])


@auth_router.post("/register", response_model=id_schemas.TokenPairResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: id_schemas.RegisterRequest, request: Request, db: Session = Depends(get_db)
) -> id_schemas.TokenPairResponse:
    return service.register_user(db, payload, session_meta=service.extract_session_metadata(request))


@auth_router.post("/login", response_model=id_schemas.TokenPairResponse | id_schemas.MfaChallengeResponse)
def login(
    payload: id_schemas.LoginRequest, request: Request, db: Session = Depends(get_db)
) -> id_schemas.TokenPairResponse | id_schemas.MfaChallengeResponse:
    enforce_rate_limit("auth:login", identifier=client_rate_identifier(request), db=db)
    meta = service.extract_session_metadata(request, payload.session_label, payload.platform)
    return service.login_user(db, payload, session_meta=meta)


@auth_router.post("/refresh", response_model=id_schemas.TokenPairResponse)
def refresh(
    payload: id_schemas.RefreshRequest, request: Request, db: Session = Depends(get_db)
) -> id_schemas.TokenPairResponse:
    meta = service.extract_session_metadata(request)
    return service.refresh_tokens(db, payload.refresh_token, session_meta=meta)


@auth_router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    payload: id_schemas.RefreshRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    service.logout_user(db, user=user, raw_refresh_token=payload.refresh_token)


@users_router.get("/me", response_model=id_schemas.UserMeResponse)
def get_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> id_schemas.UserMeResponse:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    return id_schemas.UserMeResponse(
        id=user.id,
        email=user.email,
        phone=user.phone,
        role=user.role,
        is_adult_verified=user.is_adult_verified,
        onboarding_stage=user.onboarding_stage,
        onboarding_completed=user.onboarding_completed,
        display_name=profile.display_name if profile else "",
        username=profile.username if profile else None,
        bio=profile.bio if profile else None,
        fitness_interests=profile.fitness_interests if profile else [],
        highlighted_achievements=profile.highlighted_achievements if profile else [],
        profile_theme=profile.profile_theme if profile else "vital_lime",
        date_of_birth=profile.date_of_birth if profile else None,
        biological_sex=profile.biological_sex if profile else None,
        height_cm=profile.height_cm if profile else None,
        country=profile.country if profile else "IN",
        location_city=profile.location_city if profile else None,
        preferred_language=profile.preferred_language if profile else "en",
        timezone=profile.timezone if profile else "Asia/Kolkata",
        no_numbers_mode=settings.no_numbers_mode if settings else False,
        hide_weight_trends=settings.hide_weight_trends if settings else False,
        dietary_pattern=prefs.dietary_pattern if prefs else None,
        modalities=prefs.modalities if prefs else [],
        onboarding_draft=prefs.onboarding_draft if prefs else {},
        notification_tone=prefs.notification_tone if prefs else "gentle",
        daily_reminder_cap=prefs.daily_reminder_cap if prefs else 4,
        quiet_hours_start=prefs.quiet_hours_start if prefs else "22:30",
        quiet_hours_end=prefs.quiet_hours_end if prefs else "07:00",
        created_at=user.created_at,
    )


@users_router.put("/me")
def put_me(
    payload: id_schemas.UserProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    profile = service.update_profile(db, user, payload)
    return {
        "user_id": user.id,
        "display_name": profile.display_name,
        "username": profile.username,
        "bio": profile.bio,
        "fitness_interests": profile.fitness_interests,
        "highlighted_achievements": profile.highlighted_achievements,
        "profile_theme": profile.profile_theme,
        "height_cm": profile.height_cm,
        "biological_sex": profile.biological_sex,
        "country": profile.country,
        "location_city": profile.location_city,
        "preferred_language": profile.preferred_language,
        "timezone": profile.timezone,
    }


@users_router.get("/me/preferences")
def get_preferences(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    prefs = service.get_or_create_preferences(db, user)
    return {
        "wake_time": prefs.wake_time,
        "sleep_time": prefs.sleep_time,
        "work_schedule": prefs.work_schedule,
        "preferred_workout_time": prefs.preferred_workout_time,
        "available_workout_minutes": prefs.available_workout_minutes,
        "gym_available": prefs.gym_available,
        "home_equipment": prefs.home_equipment,
        "food_preferences": prefs.food_preferences,
        "dietary_restrictions": prefs.dietary_restrictions,
        "dietary_pattern": prefs.dietary_pattern,
        "modalities": prefs.modalities,
        "onboarding_draft": prefs.onboarding_draft,
        "notification_tone": prefs.notification_tone,
        "daily_reminder_cap": prefs.daily_reminder_cap,
        "quiet_hours_start": prefs.quiet_hours_start,
        "quiet_hours_end": prefs.quiet_hours_end,
        "cooking_availability": prefs.cooking_availability,
        "typical_meal_times": prefs.typical_meal_times,
        "approximate_food_budget_inr": prefs.approximate_food_budget_inr,
        "training_preferences": prefs.training_preferences,
    }


@users_router.put("/me/preferences")
def put_preferences(
    payload: id_schemas.UserPreferenceUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    prefs = service.update_preferences(db, user, payload)
    return {"user_id": user.id, "updated": True, "gym_available": prefs.gym_available}


@users_router.post("/me/onboarding/stage")
def onboarding_stage(
    payload: id_schemas.OnboardingStageRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return service.submit_onboarding_stage(db, user, payload)


@users_router.get("/me/consents")
def list_consents(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    return service.list_user_consents(db, user.id)


@users_router.put("/me/consents")
def update_consent(
    payload: id_schemas.ConsentUpdateRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    def _apply() -> dict[str, Any]:
        row = service.upsert_consent(db, user, payload)
        return {
            "consent_type": row.consent_type,
            "policy_version": row.policy_version,
            "granted": row.granted,
            "granted_at": format_utc_iso(row.granted_at),
            "revoked_at": format_utc_iso(row.revoked_at),
        }

    return execute_idempotent(
        db,
        user_id=user.id,
        scope="identity:consent",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=_apply,
    )


@users_router.get("/me/account-centre")
def get_account_centre(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    return service.get_account_centre(db, user)


@users_router.put("/me/settings")
def update_user_settings(
    payload: id_schemas.UserSettingsUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    s = service.update_settings(db, user, payload.model_dump(exclude_unset=True))
    return {
        "default_post_visibility": s.default_post_visibility,
        "allow_friend_requests": s.allow_friend_requests,
        "show_on_leaderboards": s.show_on_leaderboards,
        "units_system": s.units_system,
        "is_private_account": s.is_private_account,
        "allow_messages_from": s.allow_messages_from,
        "theme_preference": s.theme_preference,
        "two_factor_enabled": s.two_factor_enabled,
        "reduced_motion": s.reduced_motion,
        "no_numbers_mode": s.no_numbers_mode,
        "hide_weight_trends": s.hide_weight_trends,
    }


@users_router.post("/me/change-password")
def change_password_route(
    payload: id_schemas.ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    service.change_password(db, user, payload.current_password, payload.new_password)
    return {"changed": True}


@users_router.post("/me/logout-all")
def logout_all_route(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, int]:
    revoked = service.logout_all_sessions(db, user)
    return {"revoked_sessions": revoked}
