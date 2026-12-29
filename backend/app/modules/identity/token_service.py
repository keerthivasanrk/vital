"""JWT and refresh-token rotation, session metadata, brute-force lockout, and MFA login gating."""

import math
from dataclasses import dataclass
from datetime import timedelta

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import ensure_utc, utcnow
from app.core.encryption import mask_ip_prefix
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.core.security import (
    create_access_token,
    create_mfa_challenge_token,
    generate_nonce,
    hash_password,
    hash_token,
    verify_password,
)
from app.modules.identity.mfa_service import verify_mfa_code
from app.modules.identity.models import RefreshToken, User, UserSettings
from app.modules.identity.models_security import UserMfaFactor
from app.modules.identity.schemas import LoginRequest, MfaChallengeResponse, TokenPairResponse


@dataclass(frozen=True, slots=True)
class SessionMetadata:
    """Bounded non-PII client session context persisted on issued refresh tokens."""

    session_label: str = "VITAL Session"
    platform: str = "api"
    ip_prefix: str | None = None
    user_agent_hash: str | None = None


def extract_session_metadata(
    request: Request | None, session_label: str | None = None, platform: str | None = None
) -> SessionMetadata:
    """Extract non-PII platform, masked IP prefix, and hashed user-agent from a request."""
    if request is None:
        return SessionMetadata(
            session_label=(session_label or "VITAL Session")[:80],
            platform=(platform or "api")[:24],
        )
    raw_host = request.client.host if request.client else None
    ua = request.headers.get("user-agent", "").strip()
    hdr_plat = (platform or request.headers.get("x-vital-platform") or "api").strip()
    hdr_label = (session_label or request.headers.get("x-session-label") or "VITAL Session").strip()
    return SessionMetadata(
        session_label=(hdr_label or "VITAL Session")[:80],
        platform=(hdr_plat or "api")[:24],
        ip_prefix=mask_ip_prefix(raw_host),
        user_agent_hash=hash_token(ua) if ua else None,
    )


def issue_token_pair(
    db: Session, user: User, *, session_meta: SessionMetadata | None = None
) -> TokenPairResponse:
    """Persist a RefreshToken session row and mint a sid-bound JWT access token."""
    settings = get_settings()
    meta = session_meta or SessionMetadata()
    now = utcnow()
    raw_refresh = generate_nonce(32)
    refresh_row = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw_refresh),
        expires_at=now + timedelta(days=settings.refresh_token_expire_days),
        session_label=meta.session_label[:80],
        platform=meta.platform[:24],
        ip_prefix=meta.ip_prefix,
        user_agent_hash=meta.user_agent_hash,
        last_used_at=now,
    )
    db.add(refresh_row)
    db.flush()
    access = create_access_token(subject=user.id, role=user.role, sid=refresh_row.id)
    return TokenPairResponse(access_token=access, refresh_token=raw_refresh, user_id=user.id, role=user.role)


def _raise_locked_if_active(user: User) -> None:
    now = utcnow()
    locked_until = ensure_utc(user.locked_until)
    if locked_until is not None and locked_until > now:
        retry_secs = max(1, math.ceil((locked_until - now).total_seconds()))
        raise VitalAppError(
            status_code=423,
            error_code="account_temporarily_locked",
            title="Account Temporarily Locked",
            detail="Account is temporarily locked due to repeated failed login attempts.",
            headers={"Retry-After": str(retry_secs)},
        )


def login_user(
    db: Session, payload: LoginRequest, *, session_meta: SessionMetadata | None = None
) -> TokenPairResponse | MfaChallengeResponse:
    """Authenticate an active user with brute-force lockout and optional 2FA challenge."""
    stmt = select(User)
    if payload.email:
        stmt = stmt.where(User.email == payload.email.lower())
    elif payload.phone:
        stmt = stmt.where(User.phone == payload.phone)
    else:
        raise VitalAppError(status_code=400, error_code="identifier_required", title="Identifier Required", detail="Email or phone required.")

    user = db.scalar(stmt)
    if not user:
        raise VitalAppError(status_code=401, error_code="invalid_credentials", title="Invalid Credentials", detail="Invalid credentials.")
    if not user.is_active or user.deleted_at is not None:
        raise VitalAppError(status_code=403, error_code="account_inactive", title="Account Inactive", detail="Account inactive.")

    _raise_locked_if_active(user)
    settings = get_settings()
    now = utcnow()
    if not verify_password(payload.password, user.password_hash):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= settings.max_failed_logins:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
            record_audit(
                db, actor_user_id=user.id, action="LOGIN_LOCKED", target_type="user",
                target_id=user.id, details={"failed_login_attempts": user.failed_login_attempts},
            )
            db.commit()
            raise VitalAppError(
                status_code=423, error_code="account_temporarily_locked", title="Account Temporarily Locked",
                detail="Too many failed login attempts. Account temporarily locked.",
                headers={"Retry-After": str(settings.lockout_minutes * 60)},
            )
        db.commit()
        raise VitalAppError(status_code=401, error_code="invalid_credentials", title="Invalid Credentials", detail="Invalid credentials.")

    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login_at = now

    user_settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    mfa_factor = db.scalar(
        select(UserMfaFactor).where(
            UserMfaFactor.user_id == user.id, UserMfaFactor.factor_type == "totp", UserMfaFactor.verified_at.is_not(None)
        )
    )
    if user_settings is not None and user_settings.two_factor_enabled and mfa_factor is not None:
        if payload.totp_code and payload.totp_code.strip():
            if not verify_mfa_code(db, user, payload.totp_code.strip(), commit=False):
                db.commit()
                raise VitalAppError(status_code=401, error_code="invalid_mfa_code", title="Invalid MFA Code", detail="Invalid 2FA verification code.")
        else:
            db.commit()
            challenge = create_mfa_challenge_token(user.id, factor_types=("totp", "backup_code"))
            return MfaChallengeResponse(
                mfa_required=True, mfa_challenge_token=challenge,
                factors=["totp", "backup_code"], user_id=user.id, role=user.role,
            )

    tokens = issue_token_pair(db, user, session_meta=session_meta)
    db.commit()
    return tokens


def refresh_tokens(
    db: Session, raw_refresh_token: str, *, session_meta: SessionMetadata | None = None
) -> TokenPairResponse:
    """Rotate refresh tokens and revoke the active family upon reuse detection."""
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_refresh_token)))
    if not row:
        raise VitalAppError(status_code=401, error_code="invalid_refresh_token", title="Invalid Refresh Token", detail="Invalid refresh token.")

    now = utcnow()
    expires_at = ensure_utc(row.expires_at)
    if row.revoked_at is not None:
        if row.replaced_by_id is not None:
            for tok in db.scalars(select(RefreshToken).where(RefreshToken.user_id == row.user_id, RefreshToken.revoked_at.is_(None))).all():
                tok.revoked_at = now
            db.commit()
            raise VitalAppError(status_code=401, error_code="refresh_token_reused", title="Refresh Token Reused", detail="Refresh token reused.")
        raise VitalAppError(status_code=401, error_code="refresh_token_revoked", title="Refresh Token Revoked", detail="Refresh token revoked.")
    if expires_at is not None and expires_at <= now:
        raise VitalAppError(status_code=401, error_code="refresh_token_expired", title="Refresh Token Expired", detail="Refresh token expired.")

    user = db.get(User, row.user_id)
    if not user or not user.is_active or user.deleted_at is not None:
        raise VitalAppError(status_code=401, error_code="user_unavailable", title="User Unavailable", detail="User unavailable.")

    inherited_meta = session_meta or SessionMetadata(
        session_label=row.session_label, platform=row.platform,
        ip_prefix=row.ip_prefix, user_agent_hash=row.user_agent_hash,
    )
    new_pair = issue_token_pair(db, user, session_meta=inherited_meta)
    new_row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(new_pair.refresh_token)))
    row.revoked_at = now
    row.last_used_at = now
    row.replaced_by_id = new_row.id if new_row else None
    db.commit()
    return new_pair


refresh_access_token = refresh_tokens


def logout_user(db: Session, *, user: User, raw_refresh_token: str) -> None:
    """Revoke the authenticated user's refresh token cleanly."""
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_refresh_token)))
    if row is None:
        return
    if row.user_id != user.id:
        raise VitalAppError(status_code=403, error_code="token_ownership_mismatch", title="Forbidden", detail="Refresh token does not belong to the authenticated user.")
    if row.revoked_at is None:
        row.revoked_at = utcnow()
        record_audit(db, actor_user_id=user.id, action="USER_LOGOUT", target_type="refresh_token", target_id=row.id)
        db.commit()


def logout_all_sessions(db: Session, user: User) -> int:
    """Revoke all active refresh token sessions for the user."""
    now = utcnow()
    rows = db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))).all()
    for r in rows:
        r.revoked_at = now
    record_audit(db, actor_user_id=user.id, action="LOGOUT_ALL_SESSIONS", target_type="user", target_id=user.id, details={"revoked_sessions": len(rows)})
    db.commit()
    return len(rows)


def change_password(db: Session, user: User, current_password: str, new_password: str) -> None:
    """Update user password, revoke all active refresh sessions, and record an audit entry."""
    if not verify_password(current_password, user.password_hash):
        raise VitalAppError(status_code=400, error_code="invalid_current_password", title="Incorrect Password", detail="Current password is incorrect.")
    user.password_hash = hash_password(new_password)
    now = utcnow()
    active_tokens = db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))).all()
    for tok in active_tokens:
        tok.revoked_at = now
    record_audit(db, actor_user_id=user.id, action="PASSWORD_CHANGED", target_type="user", target_id=user.id, details={"revoked_sessions": len(active_tokens)})
    db.commit()
