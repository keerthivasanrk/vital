"""Per-device session management, OTP challenges, MFA completion, and external IdP exchange."""

import hmac
import secrets
from datetime import date, timedelta
from typing import Any, Literal, assert_never

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth_provider import ExternalProviderName, KeyResolver, get_auth_provider_adapter
from app.core.config import get_settings
from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.encryption import mask_email
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event, record_audit
from app.core.security import generate_nonce, hash_password, hash_token
from app.modules.identity import models as id_models
from app.modules.identity.auth_service import calculate_age_years
from app.modules.identity.mfa_service import decode_and_verify_mfa_challenge
from app.modules.identity.models_security import AuthChallenge
from app.modules.identity.schemas import TokenPairResponse
from app.modules.identity.token_service import SessionMetadata, issue_token_pair


def _sess_err(status_code: int, code: str, title: str, detail: str) -> VitalAppError:
    return VitalAppError(status_code=status_code, error_code=code, title=title, detail=detail)


def complete_mfa_login(
    db: Session, *, mfa_challenge_token: str, code: str, session_meta: SessionMetadata | None = None
) -> TokenPairResponse:
    """Validate MFA challenge JWT + TOTP/backup code and mint full session tokens."""
    user = decode_and_verify_mfa_challenge(db, mfa_challenge_token, code)
    user.last_login_at = utcnow()
    tokens = issue_token_pair(db, user, session_meta=session_meta)
    record_audit(db, actor_user_id=user.id, action="MFA_LOGIN_SUCCESS", target_type="user", target_id=user.id)
    db.commit()
    return tokens


def list_active_sessions(db: Session, user: id_models.User, current_sid: str | None = None) -> list[dict[str, Any]]:
    """Return active non-revoked sessions with accurate current-session marking."""
    now, RefreshToken = utcnow(), id_models.RefreshToken
    rows = db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)).order_by(RefreshToken.created_at.desc())).all()
    return [
        {
            "id": r.id, "session_label": r.session_label, "platform": r.platform, "ip_prefix": r.ip_prefix,
            "is_current": current_sid is not None and r.id == current_sid, "last_used_at": format_utc_iso(r.last_used_at),
            "created_at": format_utc_iso(r.created_at), "expires_at": format_utc_iso(r.expires_at),
        }
        for r in rows if (exp := ensure_utc(r.expires_at)) is not None and exp > now
    ]


def revoke_session(db: Session, user: id_models.User, session_id: str) -> dict[str, Any]:
    """Revoke a single refresh session owned by the user without disturbing other sessions."""
    row = db.scalar(select(id_models.RefreshToken).where(id_models.RefreshToken.id == session_id, id_models.RefreshToken.user_id == user.id))
    if row is None:
        raise _sess_err(404, "session_not_found", "Session Not Found", "Session not found.")
    if row.revoked_at is None:
        row.revoked_at = utcnow()
        record_audit(db, actor_user_id=user.id, action="SESSION_REVOKED", target_type="refresh_token", target_id=row.id)
        db.commit()
    return {"session_id": row.id, "revoked": True}


def revoke_device(db: Session, user: id_models.User, device_id: str) -> dict[str, Any]:
    """Mark a registered UserDevice as revoked and clear its push token."""
    device = db.scalar(select(id_models.UserDevice).where(id_models.UserDevice.id == device_id, id_models.UserDevice.user_id == user.id))
    if device is None:
        raise _sess_err(404, "device_not_found", "Device Not Found", "Device not found.")
    now = utcnow()
    device.is_revoked, device.revoked_at, device.push_token = True, now, None
    record_audit(db, actor_user_id=user.id, action="DEVICE_REVOKED", target_type="user_device", target_id=device.id)
    db.commit()
    return {"device_id": device.id, "is_revoked": True, "revoked_at": format_utc_iso(now)}


def request_otp_challenge(
    db: Session, *, channel: Literal["email", "phone"], identifier: str, purpose: Literal["login", "verify"] = "login"
) -> dict[str, Any]:
    """Create a salted single-use 6-digit OTP challenge for email or phone."""
    if not is_enabled(db, "otp_magic_link", default=True):
        raise _sess_err(403, "feature_disabled", "Feature Disabled", "OTP authentication is disabled.")
    User = id_models.User
    match channel:
        case "email":
            target = identifier.strip().lower()
            user, masked = db.scalar(select(User).where(User.email == target)), mask_email(target) or "***"
        case "phone":
            target = identifier.strip()
            user, masked = db.scalar(select(User).where(User.phone == target)), (f"***{target[-4:]}" if len(target) >= 4 else "***")
        case unreachable:
            assert_never(unreachable)

    otp_code, salt = f"{secrets.randbelow(1_000_000):06d}", secrets.token_hex(12)
    ch = AuthChallenge(
        user_id=user.id if user is not None else None, challenge_type=f"otp_{channel}",
        challenge_hash=hash_token(f"{salt}:{otp_code}"), target_identifier=target,
        payload_json={"channel": channel, "purpose": purpose, "salt": salt, "attempts": 0}, expires_at=utcnow() + timedelta(minutes=10),
    )
    db.add(ch)
    db.flush()
    emit_event(db, event_type="OTP_CHALLENGE_REQUESTED", aggregate_type="auth_challenge", aggregate_id=ch.id, payload={"channel": channel, "purpose": purpose})
    db.commit()
    resp: dict[str, Any] = {"challenge_id": ch.id, "channel": channel, "masked_target": masked, "expires_in_seconds": 600}
    if get_settings().environment.strip().lower() != "production":
        resp["dev_code"] = otp_code
    return resp


def verify_otp_challenge(
    db: Session, *, challenge_id: str, code: str, session_meta: SessionMetadata | None = None
) -> TokenPairResponse | dict[str, Any]:
    """Verify an OTP challenge code and issue tokens or confirm verification."""
    if not is_enabled(db, "otp_magic_link", default=True):
        raise _sess_err(403, "feature_disabled", "Feature Disabled", "OTP authentication is disabled.")
    ch, now = db.get(AuthChallenge, challenge_id), utcnow()
    expires_at = ensure_utc(ch.expires_at) if ch is not None else None
    if ch is None or ch.challenge_type not in {"otp_email", "otp_phone"} or ch.consumed_at is not None or expires_at is None or expires_at <= now:
        raise _sess_err(400, "invalid_or_expired_challenge", "Invalid OTP Challenge", "OTP challenge is invalid or expired.")
    attempts = int(ch.payload_json.get("attempts", 0))
    if attempts >= 5:
        ch.consumed_at = now
        db.commit()
        raise _sess_err(429, "otp_attempts_exceeded", "Too Many Attempts", "OTP challenge locked after too many attempts.")
    if not hmac.compare_digest(hash_token(f"{ch.payload_json.get('salt', '')}:{code.strip()}"), ch.challenge_hash):
        ch.payload_json = {**ch.payload_json, "attempts": attempts + 1}
        db.commit()
        raise _sess_err(401, "invalid_otp_code", "Invalid OTP Code", "Submitted OTP code is incorrect.")

    ch.consumed_at = now
    if ch.user_id is None:
        db.commit()
        if ch.payload_json.get("purpose") == "verify":
            return {"verified": True, "channel": ch.payload_json.get("channel"), "identifier": ch.target_identifier}
        raise _sess_err(404, "account_not_found", "Account Not Found", "No VITAL account matches this identifier.")
    user = db.get(id_models.User, ch.user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        db.commit()
        raise _sess_err(403, "account_inactive", "Account Inactive", "User account is unavailable.")
    user.last_login_at, user.failed_login_attempts, user.locked_until = now, 0, None
    tokens = issue_token_pair(db, user, session_meta=session_meta)
    record_audit(db, actor_user_id=user.id, action="OTP_LOGIN_SUCCESS", target_type="auth_challenge", target_id=ch.id)
    db.commit()
    return tokens


def exchange_external_provider_token(
    db: Session, *, provider: ExternalProviderName, id_token: str, display_name: str | None = None,
    dpdp_health_consent: bool = False, date_of_birth: date | None = None, issuer: str | None = None,
    audience: str | None = None, key_resolver: KeyResolver | None = None, session_meta: SessionMetadata | None = None,
) -> TokenPairResponse:
    """Verify external OIDC/Apple token, enforce flags & DPDP/18+ signup checks, and issue tokens."""
    settings, User = get_settings(), id_models.User
    if provider == "apple" and not is_enabled(db, "apple_signin_enabled", default=False):
        raise _sess_err(403, "feature_disabled", "Feature Disabled", "Sign in with Apple is currently disabled.")
    if provider != "apple" and not is_enabled(db, "oauth_social_login", default=False):
        raise _sess_err(403, "feature_disabled", "Feature Disabled", "External OAuth login is currently disabled.")
    if provider != "apple" and settings.auth_provider not in {"local", provider}:
        raise _sess_err(400, "auth_provider_mismatch", "Provider Mismatch", f"Configured auth_provider is '{settings.auth_provider}'.")

    identity = get_auth_provider_adapter(provider, issuer=issuer, audience=audience, key_resolver=key_resolver).verify_token(id_token)
    user = db.scalar(select(User).where(User.auth_provider == provider, User.external_subject_id == identity.external_subject_id))
    if user is None and identity.email and identity.email_verified:
        email_user = db.scalar(select(User).where(User.email == identity.email))
        if email_user is not None:
            if email_user.external_subject_id and email_user.external_subject_id != identity.external_subject_id:
                raise _sess_err(409, "external_identity_conflict", "Identity Conflict", "Email linked to another external identity.")
            email_user.auth_provider, email_user.external_subject_id, user = provider, identity.external_subject_id, email_user
    if user is None:
        if not dpdp_health_consent:
            raise _sess_err(400, "dpdp_consent_required", "DPDP Consent Required", "DPDP health-data consent is required.")
        if date_of_birth is None or calculate_age_years(date_of_birth) < settings.minimum_adult_age:
            raise _sess_err(400, "age_gate_blocked", "Adult Age Requirement", f"VITAL requires users aged {settings.minimum_adult_age}+.")
        user = User(
            email=identity.email, phone=identity.phone, password_hash=hash_password(generate_nonce(32)),
            is_adult_verified=True, onboarding_stage=1, auth_provider=provider, external_subject_id=identity.external_subject_id,
        )
        db.add(user)
        db.flush()
        db.add_all([
            id_models.UserProfile(user_id=user.id, display_name=(display_name or identity.display_name or "VITAL Member")[:120], username=f"vital_{user.id[:8]}", date_of_birth=date_of_birth),
            id_models.UserPreference(user_id=user.id), id_models.UserSettings(user_id=user.id),
            id_models.UserConsent(user_id=user.id, consent_type="health_data_processing", policy_version="2025.1", granted=True),
        ])
    elif not user.is_active or user.deleted_at is not None:
        raise _sess_err(403, "account_inactive", "Account Inactive", "User account is inactive.")

    user.last_login_at = utcnow()
    tokens = issue_token_pair(db, user, session_meta=session_meta)
    record_audit(db, actor_user_id=user.id, action="EXTERNAL_PROVIDER_LOGIN", target_type="user", target_id=user.id, details={"provider": provider})
    db.commit()
    return tokens
