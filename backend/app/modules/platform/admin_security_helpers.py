"""PII masking, audit-detail scrubbing, and RBAC lookup helpers for admin security operations."""

from __future__ import annotations

import re
from typing import Any, Final

from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.modules.identity.models import User

_EMAIL_RE: Final[re.Pattern[str]] = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PHONE_RE: Final[re.Pattern[str]] = re.compile(r"(?<!\w)(?:\+?\d[\d\s\-()]{7,}\d)(?!\w)")
_SENSITIVE_DETAIL_KEYS: Final[frozenset[str]] = frozenset(
    {
        "access_token", "authorization", "backup_codes", "challenge", "credential_id",
        "email", "ip_address", "mfa_challenge_token", "pan_number", "password",
        "password_hash", "phone", "private_key", "public_key", "refresh_token",
        "secret", "secret_encrypted", "step_up_token", "token", "totp_secret",
    }
)
ALLOWED_USER_ROLES: Final[frozenset[str]] = frozenset(
    {"user", "moderator", "admin", "coach", "verified_coach"}
)
PENTEST_STATUS_NOTICE: Final[str] = (
    "Automated OWASP ASVS 5.0 and MASVS v2 security controls are active; external third-party "
    "penetration testing and formal security sign-off remain pending prior to general availability."
)


def sec_err(status_code: int, error_code: str, title: str, detail: str) -> VitalAppError:
    return VitalAppError(status_code=status_code, error_code=error_code, title=title, detail=detail)


def mask_phone(phone: str | None) -> str | None:
    """Mask a phone number to its trailing 4 digits."""
    if not phone or not phone.strip():
        return None
    clean = phone.strip()
    return f"***{clean[-4:]}" if len(clean) >= 4 else "***"


def scrub_audit_value(val: Any, *, key_name: str | None = None) -> Any:
    """Recursively redact sensitive keys and inline email/phone strings in audit details."""
    if key_name is not None and key_name.lower() in _SENSITIVE_DETAIL_KEYS:
        return "[REDACTED]"
    if isinstance(val, dict):
        return {str(k): scrub_audit_value(v, key_name=str(k)) for k, v in val.items()}
    if isinstance(val, list):
        return [scrub_audit_value(item) for item in val]
    if isinstance(val, str):
        return _PHONE_RE.sub("[REDACTED_PHONE]", _EMAIL_RE.sub("[REDACTED_EMAIL]", val))
    return val


def get_active_target_user(db: Session, user_id: str) -> User:
    """Fetch a non-deleted target User or raise RFC 7807 404."""
    target = db.get(User, user_id)
    if target is None or target.deleted_at is not None:
        raise sec_err(404, "user_not_found", "User Not Found", "Target user account was not found.")
    return target
