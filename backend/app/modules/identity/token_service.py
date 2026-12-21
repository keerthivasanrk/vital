"""JWT and refresh-token rotation, logout, and password change revocation."""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import ensure_utc, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.core.security import (
    create_access_token,
    generate_nonce,
    hash_password,
    hash_token,
    verify_password,
)
from app.modules.identity.models import RefreshToken, User
from app.modules.identity.schemas import LoginRequest, TokenPairResponse


def issue_token_pair(db: Session, user: User) -> TokenPairResponse:
    """Issue a fresh JWT access token and persisted refresh token."""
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


def login_user(db: Session, payload: LoginRequest) -> TokenPairResponse:
    """Authenticate an active user and issue an access/refresh token pair."""
    stmt = select(User)
    if payload.email:
        stmt = stmt.where(User.email == payload.email.lower())
    elif payload.phone:
        stmt = stmt.where(User.phone == payload.phone)
    else:
        raise VitalAppError(
            status_code=400,
            error_code="identifier_required",
            title="Identifier Required",
            detail="Email or phone required.",
        )

    user = db.scalar(stmt)
    if not user or not verify_password(payload.password, user.password_hash):
        raise VitalAppError(
            status_code=401,
            error_code="invalid_credentials",
            title="Invalid Credentials",
            detail="Invalid credentials.",
        )
    if not user.is_active or user.deleted_at is not None:
        raise VitalAppError(
            status_code=403,
            error_code="account_inactive",
            title="Account Inactive",
            detail="Account inactive.",
        )

    tokens = issue_token_pair(db, user)
    db.commit()
    return tokens


def refresh_tokens(db: Session, raw_refresh_token: str) -> TokenPairResponse:
    """Rotate refresh tokens and revoke the entire active family upon reuse detection."""
    token_digest = hash_token(raw_refresh_token)
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_digest))
    if not row:
        raise VitalAppError(
            status_code=401,
            error_code="invalid_refresh_token",
            title="Invalid Refresh Token",
            detail="Invalid refresh token.",
        )

    now = utcnow()
    expires_at = ensure_utc(row.expires_at)

    if row.revoked_at is not None:
        active_tokens = db.scalars(
            select(RefreshToken).where(
                RefreshToken.user_id == row.user_id, RefreshToken.revoked_at.is_(None)
            )
        ).all()
        for tok in active_tokens:
            tok.revoked_at = now
        db.commit()
        raise VitalAppError(
            status_code=401,
            error_code="refresh_token_reused",
            title="Refresh Token Reused",
            detail="Refresh token reused.",
        )

    if expires_at is not None and expires_at <= now:
        raise VitalAppError(
            status_code=401,
            error_code="refresh_token_expired",
            title="Refresh Token Expired",
            detail="Refresh token expired.",
        )

    user = db.get(User, row.user_id)
    if not user or not user.is_active or user.deleted_at is not None:
        raise VitalAppError(
            status_code=401,
            error_code="user_unavailable",
            title="User Unavailable",
            detail="User unavailable.",
        )

    new_pair = issue_token_pair(db, user)
    new_row = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token(new_pair.refresh_token))
    )
    row.revoked_at = now
    row.replaced_by_id = new_row.id if new_row else None
    db.commit()
    return new_pair


def logout_user(db: Session, *, user: User, raw_refresh_token: str) -> None:
    """Revoke the authenticated user's refresh token cleanly."""
    row = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_refresh_token))
    )
    if row is None:
        return
    if row.user_id != user.id:
        raise VitalAppError(
            status_code=403,
            error_code="token_ownership_mismatch",
            title="Forbidden",
            detail="Refresh token does not belong to the authenticated user.",
        )
    if row.revoked_at is None:
        row.revoked_at = utcnow()
        record_audit(
            db,
            actor_user_id=user.id,
            action="USER_LOGOUT",
            target_type="refresh_token",
            target_id=row.id,
        )
        db.commit()


def logout_all_sessions(db: Session, user: User) -> int:
    """Revoke all active refresh token sessions for the user."""
    now = utcnow()
    rows = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)
        )
    ).all()
    for r in rows:
        r.revoked_at = now
    record_audit(
        db,
        actor_user_id=user.id,
        action="LOGOUT_ALL_SESSIONS",
        target_type="user",
        target_id=user.id,
        details={"revoked_sessions": len(rows)},
    )
    db.commit()
    return len(rows)


def change_password(
    db: Session, user: User, current_password: str, new_password: str
) -> None:
    """Update user password, revoke all active refresh sessions, and record an audit entry."""
    if not verify_password(current_password, user.password_hash):
        raise VitalAppError(
            status_code=400,
            error_code="invalid_current_password",
            title="Incorrect Password",
            detail="Current password is incorrect.",
        )
    user.password_hash = hash_password(new_password)

    now = utcnow()
    active_tokens = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None)
        )
    ).all()
    for tok in active_tokens:
        tok.revoked_at = now

    record_audit(
        db,
        actor_user_id=user.id,
        action="PASSWORD_CHANGED",
        target_type="user",
        target_id=user.id,
        details={"revoked_sessions": len(active_tokens)},
    )
    db.commit()
