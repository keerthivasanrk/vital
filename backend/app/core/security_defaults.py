"""Default Phase 9 authentication, WebAuthn, lockout, and DPDP lifecycle constants and validators."""

from dataclasses import dataclass
from typing import Final

AUTH_PROVIDER_CHOICES: Final[tuple[str, ...]] = (
    "local",
    "supabase",
    "clerk",
    "auth0",
    "firebase",
)
DEFAULT_AUTH_PROVIDER: Final[str] = "local"
DEFAULT_AUTH_ISSUER: Final[str] = "vital-api"
DEFAULT_AUTH_AUDIENCE: Final[str] = "vital-app"
DEFAULT_WEBAUTHN_RP_ID: Final[str] = "localhost"
DEFAULT_WEBAUTHN_RP_NAME: Final[str] = "VITAL"
DEFAULT_WEBAUTHN_ORIGIN: Final[str] = "http://localhost:3001"
DEFAULT_RATE_LIMIT_ENABLED: Final[bool] = True
DEFAULT_RATE_LIMIT_AUTH_PER_MINUTE: Final[int] = 30
DEFAULT_MAX_FAILED_LOGINS: Final[int] = 5
DEFAULT_LOCKOUT_MINUTES: Final[int] = 15
DEFAULT_DELETION_GRACE_DAYS: Final[int] = 7
DEFAULT_EXPORT_DOWNLOAD_TTL_HOURS: Final[int] = 24
DEFAULT_ALLOW_WS_QUERY_TOKEN: Final[bool] = True
DEFAULT_REQUIRE_ADMIN_2FA: Final[bool] = False

MAX_DELETION_GRACE_DAYS: Final[int] = 90
MAX_LOCKOUT_MINUTES: Final[int] = 1440
MAX_FAILED_LOGINS_CAP: Final[int] = 50
MAX_EXPORT_TTL_HOURS: Final[int] = 168


@dataclass(frozen=True, slots=True)
class SecuritySettingsSnapshot:
    """Typed snapshot of Phase 9 security and DPDP lifecycle settings for pure validation."""

    auth_provider: str
    auth_jwks_url: str
    auth_issuer: str
    auth_audience: str
    webauthn_rp_id: str
    webauthn_origin: str
    rate_limit_auth_per_minute: int
    max_failed_logins: int
    lockout_minutes: int
    deletion_grace_days: int
    export_download_ttl_hours: int


def collect_security_bounds_violations(cfg: SecuritySettingsSnapshot) -> list[str]:
    """Validate lockout, rate-limit, DPDP grace window, and export TTL bounds."""
    violations: list[str] = []
    if cfg.deletion_grace_days < 0 or cfg.deletion_grace_days > MAX_DELETION_GRACE_DAYS:
        violations.append(f"deletion_grace_days must be between 0 and {MAX_DELETION_GRACE_DAYS}")
    if cfg.lockout_minutes < 1 or cfg.lockout_minutes > MAX_LOCKOUT_MINUTES:
        violations.append(f"lockout_minutes must be between 1 and {MAX_LOCKOUT_MINUTES}")
    if cfg.max_failed_logins < 1 or cfg.max_failed_logins > MAX_FAILED_LOGINS_CAP:
        violations.append(f"max_failed_logins must be between 1 and {MAX_FAILED_LOGINS_CAP}")
    if cfg.rate_limit_auth_per_minute < 1:
        violations.append("rate_limit_auth_per_minute must be >= 1")
    if cfg.export_download_ttl_hours < 1 or cfg.export_download_ttl_hours > MAX_EXPORT_TTL_HOURS:
        violations.append(f"export_download_ttl_hours must be between 1 and {MAX_EXPORT_TTL_HOURS}")
    return violations


def collect_security_production_violations(cfg: SecuritySettingsSnapshot) -> list[str]:
    """Validate fail-closed external auth and WebAuthn requirements in production."""
    violations = collect_security_bounds_violations(cfg)
    provider = cfg.auth_provider.strip().lower()
    if provider != "local":
        if not cfg.auth_jwks_url.strip():
            violations.append(f"auth_jwks_url is required when auth_provider='{provider}' in production")
        if not cfg.auth_issuer.strip():
            violations.append(f"auth_issuer is required when auth_provider='{provider}' in production")
    if not cfg.webauthn_rp_id.strip():
        violations.append("webauthn_rp_id must not be empty in production")
    if not cfg.webauthn_origin.strip():
        violations.append("webauthn_origin must not be empty in production")
    return violations
