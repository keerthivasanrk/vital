"""TOTP 2FA enrollment, single-use backup code management, and step-up verification service."""

from typing import Any

import pyotp
from pyotp.exceptions import OTPVerificationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.encryption import (
    decrypt_secret,
    encrypt_secret,
    generate_backup_codes,
    hash_backup_code,
    verify_backup_code,
)
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import record_audit
from app.core.security import create_step_up_token, decode_mfa_challenge_token, verify_password
from app.modules.identity.models import User, UserSettings
from app.modules.identity.models_security import UserMfaFactor

_TOTP_ISSUER = "VITAL"


def _mfa_err(status_code: int, code: str, title: str, detail: str) -> VitalAppError:
    return VitalAppError(status_code=status_code, error_code=code, title=title, detail=detail)


def _require_totp_enabled(db: Session) -> None:
    if not is_enabled(db, "totp_2fa", default=True):
        raise _mfa_err(403, "feature_disabled", "Feature Disabled", "TOTP 2FA is currently disabled.")


def _get_totp_factor(db: Session, user_id: str) -> UserMfaFactor | None:
    return db.scalar(
        select(UserMfaFactor).where(UserMfaFactor.user_id == user_id, UserMfaFactor.factor_type == "totp")
    )


def _verify_totp_with_replay(factor: UserMfaFactor, code: str) -> int | None:
    """Verify TOTP with valid_window=1 and reject counters <= last_used_counter."""
    cleaned = code.strip().replace(" ", "")
    if not cleaned:
        return None
    totp = pyotp.TOTP(decrypt_secret(factor.secret_encrypted))
    try:
        counter = totp.verify_and_get_timecode(cleaned, valid_window=1)
    except (OTPVerificationError, ValueError):
        return None
    if factor.last_used_counter is not None and counter <= factor.last_used_counter:
        return None
    return counter


def _is_totp_format_candidate(code: str) -> bool:
    cleaned = code.strip().replace(" ", "")
    return cleaned.isdigit() and 6 <= len(cleaned) <= 8


def setup_totp(db: Session, user: User) -> dict[str, str]:
    """Generate and store an encrypted unverified TOTP seed; block overwriting active 2FA."""
    _require_totp_enabled(db)
    settings_row = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    existing = _get_totp_factor(db, user.id)
    if (existing is not None and existing.verified_at is not None) or (
        settings_row is not None and settings_row.two_factor_enabled
    ):
        raise _mfa_err(409, "mfa_already_enabled", "2FA Already Enabled", "TOTP 2FA is already active.")

    secret = pyotp.random_base32()
    encrypted = encrypt_secret(secret)
    if existing is not None:
        existing.secret_encrypted = encrypted
        existing.backup_codes_hash_json = []
        existing.verified_at = None
        existing.last_used_counter = None
    else:
        db.add(UserMfaFactor(user_id=user.id, factor_type="totp", secret_encrypted=encrypted, backup_codes_hash_json=[]))
    db.commit()
    account_name = user.email or user.phone or user.id
    return {
        "secret": secret,
        "otpauth_uri": pyotp.TOTP(secret).provisioning_uri(name=account_name, issuer_name=_TOTP_ISSUER),
        "issuer": _TOTP_ISSUER,
    }


def confirm_totp(db: Session, user: User, code: str) -> dict[str, Any]:
    """Confirm TOTP enrollment, enable 2FA, and mint 8 single-use backup codes."""
    _require_totp_enabled(db)
    factor = _get_totp_factor(db, user.id)
    if factor is None:
        raise _mfa_err(404, "mfa_setup_not_found", "TOTP Setup Not Found", "Start TOTP setup before confirming.")
    if factor.verified_at is not None:
        raise _mfa_err(409, "mfa_already_enabled", "2FA Already Enabled", "TOTP 2FA is already verified.")
    counter = _verify_totp_with_replay(factor, code)
    if counter is None:
        raise _mfa_err(401, "invalid_totp_code", "Invalid TOTP Code", "Authenticator code is invalid or expired.")

    backup_codes = generate_backup_codes(8)
    factor.verified_at = utcnow()
    factor.last_used_counter = counter
    factor.backup_codes_hash_json = [hash_backup_code(c) for c in backup_codes]

    settings_row = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    if settings_row is None:
        db.add(UserSettings(user_id=user.id, two_factor_enabled=True))
    else:
        settings_row.two_factor_enabled = True

    record_audit(
        db, actor_user_id=user.id, action="MFA_TOTP_ENABLED", target_type="user_mfa_factor",
        target_id=factor.id, details={"backup_codes_count": len(backup_codes)},
    )
    db.commit()
    return {"enabled": True, "backup_codes": backup_codes, "backup_codes_remaining": len(backup_codes)}


def verify_mfa_code(db: Session, user: User, code: str, *, commit: bool = True) -> bool:
    """Validate a TOTP code (with replay guard) or consume one single-use backup code."""
    factor = _get_totp_factor(db, user.id)
    cleaned = code.strip()
    if factor is None or factor.verified_at is None or not cleaned:
        return False

    if _is_totp_format_candidate(cleaned):
        counter = _verify_totp_with_replay(factor, cleaned)
        if counter is not None:
            factor.last_used_counter = counter
            if commit:
                db.commit()
            return True

    hashes = list(factor.backup_codes_hash_json or [])
    for idx, stored_hash in enumerate(hashes):
        if verify_backup_code(cleaned, stored_hash):
            remaining = [h for i, h in enumerate(hashes) if i != idx]
            factor.backup_codes_hash_json = remaining
            record_audit(
                db, actor_user_id=user.id, action="MFA_BACKUP_CODE_USED", target_type="user_mfa_factor",
                target_id=factor.id, details={"backup_codes_remaining": len(remaining)},
            )
            if commit:
                db.commit()
            return True
    return False


def disable_totp(db: Session, user: User, *, password: str | None = None, code: str | None = None) -> dict[str, bool]:
    """Verify step-up (password or MFA code) and remove TOTP factor."""
    if not password and not code:
        raise _mfa_err(400, "step_up_verification_required", "Step-Up Required", "Provide password or MFA code to disable 2FA.")
    verified = (bool(password) and verify_password(password, user.password_hash)) or (
        bool(code) and verify_mfa_code(db, user, code, commit=False)
    )
    if not verified:
        raise _mfa_err(401, "mfa_step_up_failed", "Verification Failed", "Invalid password or MFA code.")

    db.execute(delete(UserMfaFactor).where(UserMfaFactor.user_id == user.id, UserMfaFactor.factor_type == "totp"))
    settings_row = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    if settings_row is not None:
        settings_row.two_factor_enabled = False
    record_audit(db, actor_user_id=user.id, action="MFA_TOTP_DISABLED", target_type="user", target_id=user.id)
    db.commit()
    return {"enabled": False, "disabled": True}


def regenerate_backup_codes(db: Session, user: User, code: str) -> dict[str, Any]:
    """Verify current TOTP code and replace all single-use backup codes."""
    _require_totp_enabled(db)
    factor = _get_totp_factor(db, user.id)
    if factor is None or factor.verified_at is None:
        raise _mfa_err(404, "mfa_not_enabled", "2FA Not Enabled", "TOTP 2FA is not active.")
    counter = _verify_totp_with_replay(factor, code)
    if counter is None:
        raise _mfa_err(401, "invalid_totp_code", "Invalid TOTP Code", "Current TOTP code required to regenerate backup codes.")
    codes = generate_backup_codes(8)
    factor.last_used_counter = counter
    factor.backup_codes_hash_json = [hash_backup_code(c) for c in codes]
    record_audit(
        db, actor_user_id=user.id, action="MFA_BACKUP_CODES_REGENERATED", target_type="user_mfa_factor",
        target_id=factor.id, details={"backup_codes_count": len(codes)},
    )
    db.commit()
    return {"backup_codes": codes, "backup_codes_remaining": len(codes)}


def issue_step_up_token(
    db: Session, user: User, *, password: str | None = None, code: str | None = None, purpose: str = "account_security"
) -> dict[str, Any]:
    """Verify user identity via password or active MFA code and issue short-lived step_up_token."""
    if not password and not code:
        raise _mfa_err(400, "step_up_verification_required", "Step-Up Required", "Provide password or MFA code.")
    amr: str
    if password:
        if not verify_password(password, user.password_hash):
            raise _mfa_err(401, "invalid_credentials", "Invalid Credentials", "Password verification failed.")
        amr = "password"
    elif code is not None and verify_mfa_code(db, user, code, commit=False):
        amr = "mfa"
    else:
        raise _mfa_err(401, "invalid_mfa_code", "Invalid MFA Code", "MFA verification failed.")

    token = create_step_up_token(user.id, purpose=purpose, amr=amr)
    record_audit(
        db, actor_user_id=user.id, action="STEP_UP_VERIFIED", target_type="user",
        target_id=user.id, details={"purpose": purpose, "amr": amr},
    )
    db.commit()
    return {"step_up_token": token, "expires_in_seconds": 600, "amr": amr, "purpose": purpose}


def decode_and_verify_mfa_challenge(db: Session, mfa_challenge_token: str, code: str) -> User:
    """Validate an MFA challenge JWT and second-factor TOTP/backup code, returning the User."""
    import jwt

    try:
        claims = decode_mfa_challenge_token(mfa_challenge_token)
    except jwt.PyJWTError as exc:
        raise _mfa_err(401, "invalid_mfa_challenge", "Invalid MFA Challenge", "MFA challenge token invalid or expired.") from exc
    user = db.get(User, str(claims.get("sub") or ""))
    if user is None or not user.is_active or user.deleted_at is not None:
        raise _mfa_err(403, "account_inactive", "Account Inactive", "User account is unavailable.")
    if not verify_mfa_code(db, user, code, commit=False):
        raise _mfa_err(401, "invalid_mfa_code", "Invalid MFA Code", "Invalid authenticator or backup code.")
    return user
