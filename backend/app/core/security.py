"""Cryptographic utilities for passwords, JWTs, MFA/step-up tokens, and token hashes."""

import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt

from app.core.config import get_settings
from app.core.security_defaults import DEFAULT_AUTH_AUDIENCE, DEFAULT_AUTH_ISSUER


def hash_password(password: str) -> str:
    """Hash a password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    iterations = 260_000
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations)
    return f"pbkdf2_sha256${iterations}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a password in constant time against its stored PBKDF2 hash."""
    try:
        scheme, iter_str, salt, expected_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
    except ValueError:
        return False
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations)
    return hmac.compare_digest(dk.hex(), expected_hex)


def hash_token(raw_token: str) -> str:
    """Hash an opaque token (refresh token, OTP, challenge, or API token) with SHA-256."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_nonce(nbytes: int = 24) -> str:
    return secrets.token_urlsafe(nbytes)


def _jwt_issuer_and_audience() -> tuple[str, str]:
    settings = get_settings()
    issuer = settings.auth_issuer.strip() or DEFAULT_AUTH_ISSUER
    audience = settings.auth_audience.strip() or DEFAULT_AUTH_AUDIENCE
    return issuer, audience


def _mint_jwt(
    *,
    subject: str,
    token_type: str,
    expires_delta: timedelta,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    settings = get_settings()
    issuer, audience = _jwt_issuer_and_audience()
    now = datetime.now(UTC)
    expire = now + expires_delta
    payload: dict[str, Any] = {
        "sub": subject,
        "type": token_type,
        "jti": generate_nonce(16),
        "iss": issuer,
        "aud": audience,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def _decode_jwt(token: str, *, expected_type: str) -> dict[str, Any]:
    settings = get_settings()
    issuer, audience = _jwt_issuer_and_audience()
    unverified = jwt.decode(
        token,
        algorithms=[settings.jwt_algorithm],
        options={"verify_signature": False, "verify_exp": False, "verify_aud": False},
    )
    decode_kwargs: dict[str, Any] = {}
    if "aud" in unverified:
        decode_kwargs["audience"] = audience
    if "iss" in unverified:
        decode_kwargs["issuer"] = issuer
    payload = jwt.decode(
        token,
        settings.secret_key,
        algorithms=[settings.jwt_algorithm],
        **decode_kwargs,
    )
    if payload.get("type") != expected_type:
        raise jwt.InvalidTokenError("Invalid token type")
    return payload


def create_access_token(
    subject: str,
    role: str = "user",
    extra_claims: dict[str, Any] | None = None,
    expires_delta: timedelta | None = None,
    sid: str | None = None,
) -> str:
    """Mint a signed JWT access token carrying jti, iss, aud, role, and optional sid claims."""
    settings = get_settings()
    claims: dict[str, Any] = {"role": role}
    if sid is not None:
        claims["sid"] = sid
    if extra_claims:
        claims.update(extra_claims)
    return _mint_jwt(
        subject=subject,
        token_type="access",
        expires_delta=expires_delta or timedelta(minutes=settings.access_token_expire_minutes),
        extra_claims=claims,
    )


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate an access JWT, verifying signature, exp, and iss/aud when present."""
    return _decode_jwt(token, expected_type="access")


def create_mfa_challenge_token(
    subject: str,
    *,
    factor_types: tuple[str, ...] = ("totp",),
    expires_delta: timedelta | None = None,
) -> str:
    """Mint a short-lived MFA challenge token restricting access until second factor passes."""
    return _mint_jwt(
        subject=subject,
        token_type="mfa_challenge",
        expires_delta=expires_delta or timedelta(minutes=5),
        extra_claims={"factors": list(factor_types)},
    )


def decode_mfa_challenge_token(token: str) -> dict[str, Any]:
    """Decode and validate an MFA challenge token."""
    return _decode_jwt(token, expected_type="mfa_challenge")


def create_step_up_token(
    subject: str,
    *,
    purpose: str = "account_security",
    amr: str = "password",
    expires_delta: timedelta | None = None,
) -> str:
    """Mint a short-lived step-up verification token for sensitive privacy or security edits."""
    return _mint_jwt(
        subject=subject,
        token_type="step_up",
        expires_delta=expires_delta or timedelta(minutes=10),
        extra_claims={"purpose": purpose, "amr": amr},
    )


def decode_step_up_token(
    token: str, *, expected_purpose: str | None = None
) -> dict[str, Any]:
    """Decode a step-up token and enforce optional purpose matching."""
    payload = _decode_jwt(token, expected_type="step_up")
    if expected_purpose is not None and payload.get("purpose") != expected_purpose:
        raise jwt.InvalidTokenError("Step-up token purpose mismatch")
    return payload
