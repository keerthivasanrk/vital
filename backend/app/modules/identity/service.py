"""Business logic for authentication, 18+ age gate, 5-stage onboarding, profiles, and consents."""

from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import utcnow
from app.core.outbox import emit_event, record_audit
from app.core.security import (
    create_access_token,
    generate_nonce,
    hash_password,
    hash_token,
    verify_password,
)
from app.modules.identity.models import (
    RefreshToken,
    User,
    UserConsent,
    UserPreference,
    UserProfile,
    UserSettings,
)
from app.modules.identity.schemas import (
    ConsentUpdateRequest,
    LoginRequest,
    OnboardingStageRequest,
    RegisterRequest,
    TokenPairResponse,
    UserPreferenceUpdate,
    UserProfileUpdate,
)


def calculate_age_years(dob: date, today: date | None = None) -> int:
    ref = today or date.today()
    return ref.year - dob.year - ((ref.month, ref.day) < (dob.month, dob.day))


def _issue_token_pair(db: Session, user: User) -> TokenPairResponse:
    settings = get_settings()
    access = create_access_token(subject=user.id, role=user.role)
    raw_refresh = generate_nonce(32)
    refresh_row = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw_refresh),
        expires_at=utcnow() + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(refresh_row)
    db.flush()
    return TokenPairResponse(
        access_token=access,
        refresh_token=raw_refresh,
        user_id=user.id,
        role=user.role,
    )


def register_user(db: Session, payload: RegisterRequest) -> TokenPairResponse:
    settings = get_settings()
    if not payload.dpdp_health_consent:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit DPDP health-data processing consent is required to create a VITAL account.",
        )
    age = calculate_age_years(payload.date_of_birth)
    if age < settings.minimum_adult_age:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"VITAL personalized health calculations are currently available for adults aged {settings.minimum_adult_age}+.",
        )

    if payload.email and db.scalar(select(User).where(User.email == payload.email.lower())):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")
    if payload.phone and db.scalar(select(User).where(User.phone == payload.phone)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Phone already registered")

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
        granted=payload.dpdp_health_consent,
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
    )
    tokens = _issue_token_pair(db, user)
    db.commit()
    return tokens


def login_user(db: Session, payload: LoginRequest) -> TokenPairResponse:
    stmt = select(User)
    if payload.email:
        stmt = stmt.where(User.email == payload.email.lower())
    elif payload.phone:
        stmt = stmt.where(User.phone == payload.phone)
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email or phone required")

    user = db.scalar(stmt)
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    if not user.is_active or user.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account inactive")

    tokens = _issue_token_pair(db, user)
    db.commit()
    return tokens


def refresh_tokens(db: Session, raw_refresh_token: str) -> TokenPairResponse:
    token_digest = hash_token(raw_refresh_token)
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_digest))
    if not row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    now = utcnow()
    expires_at = row.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if row.revoked_at is not None:
        # Refresh token reuse detected: revoke all active tokens for this user.
        active_tokens = db.scalars(
            select(RefreshToken).where(
                RefreshToken.user_id == row.user_id, RefreshToken.revoked_at.is_(None)
            )
        ).all()
        for tok in active_tokens:
            tok.revoked_at = now
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token reused")

    if expires_at <= now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token expired")

    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User unavailable")

    new_pair = _issue_token_pair(db, user)
    new_row = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token(new_pair.refresh_token))
    )
    row.revoked_at = now
    row.replaced_by_id = new_row.id if new_row else None
    db.commit()
    return new_pair


def logout_user(db: Session, raw_refresh_token: str) -> None:
    row = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_refresh_token))
    )
    if row and row.revoked_at is None:
        row.revoked_at = utcnow()
        db.commit()


def update_profile(db: Session, user: User, payload: UserProfileUpdate) -> UserProfile:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found")

    updates = payload.model_dump(exclude_unset=True)
    if "date_of_birth" in updates and updates["date_of_birth"] is not None:
        if calculate_age_years(updates["date_of_birth"]) < get_settings().minimum_adult_age:
            raise HTTPException(status_code=400, detail="User must be 18+ years old")
    if "username" in updates and updates["username"] is not None:
        clean_handle = updates["username"].strip().lower()
        existing_handle = db.scalar(
            select(UserProfile).where(
                UserProfile.username == clean_handle, UserProfile.user_id != user.id
            )
        )
        if existing_handle:
            raise HTTPException(status_code=409, detail="Username already taken")
        updates["username"] = clean_handle

    for field, value in updates.items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile


def update_preferences(db: Session, user: User, payload: UserPreferenceUpdate) -> UserPreference:
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if not prefs:
        prefs = UserPreference(user_id=user.id)
        db.add(prefs)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(prefs, field, value)
    db.commit()
    db.refresh(prefs)
    return prefs


def submit_onboarding_stage(
    db: Session, user: User, req: OnboardingStageRequest
) -> dict[str, object]:
    """Process conversational onboarding stages 1..5."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    data = req.data

    if req.stage == 1 and profile:
        for field in (
            "display_name",
            "biological_sex",
            "height_cm",
            "country",
            "location_city",
            "preferred_language",
            "timezone",
        ):
            if field in data and data[field] is not None:
                setattr(profile, field, data[field])
    elif req.stage == 2:
        from app.modules.health.schemas import MeasurementCreateRequest
        from app.modules.health.service import record_measurement_and_recalculate

        if "weight_kg" in data and data["weight_kg"] is not None:
            record_measurement_and_recalculate(
                db,
                user,
                MeasurementCreateRequest(
                    weight_kg=float(data["weight_kg"]),
                    height_cm=float(data["height_cm"]) if data.get("height_cm") else None,
                    waist_cm=float(data["waist_cm"]) if data.get("waist_cm") else None,
                    body_fat_pct=float(data["body_fat_pct"]) if data.get("body_fat_pct") else None,
                    muscle_mass_kg=float(data["muscle_mass_kg"]) if data.get("muscle_mass_kg") else None,
                    activity_level=str(data.get("activity_level", "moderately_active")),
                ),
            )
    elif req.stage == 3:
        from app.modules.health.schemas import GoalCreateRequest
        from app.modules.health.service import create_or_replace_goal

        if "primary_objective" in data and data["primary_objective"]:
            create_or_replace_goal(
                db,
                user,
                GoalCreateRequest(
                    primary_objective=str(data["primary_objective"]),
                    secondary_objectives=list(data.get("secondary_objectives", [])),
                    goal_weight_kg=float(data["goal_weight_kg"]) if data.get("goal_weight_kg") else None,
                    experience_level=str(data.get("experience_level", "beginner")),  # type: ignore[arg-type]
                ),
            )
    elif req.stage == 4 and prefs:
        for field in (
            "wake_time",
            "sleep_time",
            "work_schedule",
            "preferred_workout_time",
            "available_workout_minutes",
            "gym_available",
            "home_equipment",
            "food_preferences",
            "dietary_restrictions",
            "cooking_availability",
            "typical_meal_times",
            "approximate_food_budget_inr",
        ):
            if field in data and data[field] is not None:
                setattr(prefs, field, data[field])
    elif req.stage == 5 and prefs:
        if "training_preferences" in data:
            prefs.training_preferences = data["training_preferences"]

    user.onboarding_stage = max(user.onboarding_stage, req.stage)
    if req.stage >= 5 and not user.onboarding_completed:
        user.onboarding_completed = True
        emit_event(
            db,
            event_type="PROFILE_COMPLETED",
            aggregate_type="user",
            aggregate_id=user.id,
            payload={"completed_at": datetime.now(timezone.utc).isoformat()},
        )

    db.commit()
    return {
        "user_id": user.id,
        "stage_recorded": req.stage,
        "onboarding_stage": user.onboarding_stage,
        "onboarding_completed": user.onboarding_completed,
    }


def upsert_consent(db: Session, user: User, req: ConsentUpdateRequest) -> UserConsent:
    existing = db.scalar(
        select(UserConsent).where(
            UserConsent.user_id == user.id,
            UserConsent.consent_type == req.consent_type,
        )
    )
    now = utcnow()
    if existing:
        existing.policy_version = req.policy_version
        existing.granted = req.granted
        if req.granted:
            existing.granted_at = now
            existing.revoked_at = None
        else:
            existing.revoked_at = now
        consent = existing
    else:
        consent = UserConsent(
            user_id=user.id,
            consent_type=req.consent_type,
            policy_version=req.policy_version,
            granted=req.granted,
            revoked_at=None if req.granted else now,
        )
        db.add(consent)

    record_audit(
        db,
        actor_user_id=user.id,
        action="CONSENT_UPDATED",
        target_type="user_consent",
        target_id=req.consent_type,
        details={"granted": req.granted, "policy_version": req.policy_version},
    )
    db.commit()
    db.refresh(consent)
    return consent


def get_account_centre(db: Session, user: User) -> dict:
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
            "created_at": user.created_at,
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
                {"id": s.id, "created_at": s.created_at, "expires_at": s.expires_at}
                for s in active_sessions[:10]
            ],
        },
        "consents": [
            {
                "consent_type": c.consent_type,
                "policy_version": c.policy_version,
                "granted": c.granted,
                "granted_at": c.granted_at,
            }
            for c in consents
        ],
    }


def update_settings(db: Session, user: User, updates: dict) -> UserSettings:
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


def change_password(db: Session, user: User, current_password: str, new_password: str) -> None:
    if not verify_password(current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    user.password_hash = hash_password(new_password)
    record_audit(
        db,
        actor_user_id=user.id,
        action="PASSWORD_CHANGED",
        target_type="user",
        target_id=user.id,
    )
    db.commit()


def logout_all_sessions(db: Session, user: User) -> int:
    now = utcnow()
    rows = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)
        )
    ).all()
    for r in rows:
        r.revoked_at = now
    db.commit()
    return len(rows)

