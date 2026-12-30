"""Application settings loaded from environment variables."""

import json
from functools import lru_cache
from typing import Annotated, Final

from pydantic import ValidationInfo, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

from app.core import billing_defaults as bd
from app.core import launch_defaults as ld
from app.core import security_defaults as sec

_DEFAULT_SECRET_KEY: Final[str] = "dev-secret-change-in-production-min-32-chars"
_DEFAULT_RAZORPAY_SECRET: Final[str] = "dev-razorpay-webhook-secret"
_DEFAULT_REVENUECAT_AUTH: Final[str] = "dev-revenuecat-auth"
_DEFAULT_CORS_ORIGINS: Final[list[str]] = ["http://localhost:3001", "http://localhost:8081"]
_PROVIDER_CHOICES: Final[dict[str, tuple[str, ...]]] = {
    "llm_provider": ("deterministic", "openai", "gemini"),
    "clip_provider": ("local", "mux"),
    "chat_provider": ("inhouse_ws", "stream_chat"),
    "moderation_provider": ("deterministic", "hybrid", "openai", "perspective"),
    "push_provider": ("local_log", "expo_push", "onesignal"),
    "billing_provider": bd.BILLING_PROVIDER_CHOICES,
    "auth_provider": sec.AUTH_PROVIDER_CHOICES,
}


class InvalidConfigurationOptionError(ValueError):
    """Raised when a configured provider option is outside its supported allowlist."""

    def __init__(self, field_name: str, allowed: tuple[str, ...]) -> None:
        self.field_name = field_name
        self.allowed = allowed
        super().__init__(f"{field_name} must be one of: {', '.join(allowed)}")


class ConfigurationValidationError(ValueError):
    """Raised when environment settings violate bounds or production safety invariants."""

    def __init__(self, scope: str, violations: list[str]) -> None:
        self.scope = scope
        self.violations = tuple(violations)
        super().__init__(f"Invalid {scope} configuration: " + "; ".join(violations))


class Settings(BaseSettings):
    """Typed application settings parsed from VITAL_* environment variables."""

    model_config = SettingsConfigDict(env_prefix="VITAL_", env_file=".env", extra="ignore")

    app_name: str = "VITAL API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    database_url: str = "sqlite:///./vital_dev.db"
    redis_url: str = "redis://localhost:6379/0"
    local_storage_dir: str = "./local_storage"
    s3_endpoint_url: str | None = None
    s3_evidence_bucket: str = "vital-evidence-private"
    s3_social_bucket: str = "vital-social-public"

    cors_origins: Annotated[list[str], NoDecode] = list(_DEFAULT_CORS_ORIGINS)
    food_provider: str = "demo"
    ifct_commercial_license_verified: bool = False
    usda_fdc_api_key: str | None = None
    off_user_agent: str = "VITAL/1.0 (https://vital.example.invalid)"
    vision_api_key: str | None = None
    vision_api_base: str | None = None
    vision_model: str = "gpt-4o-mini"
    llm_provider: str = "deterministic"
    llm_api_key: str | None = None
    llm_api_base: str | None = None
    llm_model: str = "gpt-4o-mini"
    llm_fallback_model: str = "gemini-2.5-flash-lite"
    llm_timeout_seconds: float = 15.0
    llm_daily_cost_cap_usd: float = 5.0
    sentry_dsn: str | None = None
    posthog_api_key: str | None = None
    run_create_all_on_startup: bool = False

    secret_key: str = _DEFAULT_SECRET_KEY
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 30
    capture_nonce_expire_minutes: int = 15

    minimum_adult_age: int = 18
    razorpay_webhook_secret: str = _DEFAULT_RAZORPAY_SECRET
    revenuecat_webhook_auth: str = _DEFAULT_REVENUECAT_AUTH

    clip_provider: str = "local"
    mux_token_id: str = ""
    mux_token_secret: str = ""
    mux_webhook_secret: str = ""
    chat_provider: str = "inhouse_ws"
    stream_chat_api_key: str = ""
    stream_chat_api_secret: str = ""
    moderation_provider: str = "deterministic"
    grievance_officer_name: str = "VITAL Grievance Officer"
    grievance_officer_email: str = "grievance@vital.example"
    grievance_officer_address: str = "Bengaluru, Karnataka, India"

    push_provider: str = "local_log"
    expo_push_access_token: str = ""
    onesignal_app_id: str = ""
    onesignal_api_key: str = ""
    notifications_daily_cap_hard_limit: int = 8

    billing_provider: str = bd.DEFAULT_BILLING_PROVIDER
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    revenuecat_api_key: str = ""
    platform_commission_bps: int = bd.DEFAULT_PLATFORM_COMMISSION_BPS
    gst_on_commission_bps: int = bd.DEFAULT_GST_ON_COMMISSION_BPS
    gst_tcs_bps: int = bd.DEFAULT_GST_TCS_BPS
    tds_194o_bps: int = bd.DEFAULT_TDS_194O_BPS
    tds_194o_non_pan_bps: int = bd.DEFAULT_TDS_194O_NON_PAN_BPS
    tds_194o_annual_exemption_paise: int = bd.DEFAULT_TDS_194O_ANNUAL_EXEMPTION_PAISE
    payout_settlement_days: int = bd.DEFAULT_PAYOUT_SETTLEMENT_DAYS

    auth_provider: str = sec.DEFAULT_AUTH_PROVIDER
    auth_jwks_url: str = ""
    auth_issuer: str = ""
    auth_audience: str = ""
    webauthn_rp_id: str = sec.DEFAULT_WEBAUTHN_RP_ID
    webauthn_rp_name: str = sec.DEFAULT_WEBAUTHN_RP_NAME
    webauthn_origin: str = sec.DEFAULT_WEBAUTHN_ORIGIN
    field_encryption_key: str = ""
    rate_limit_enabled: bool = sec.DEFAULT_RATE_LIMIT_ENABLED
    rate_limit_auth_per_minute: int = sec.DEFAULT_RATE_LIMIT_AUTH_PER_MINUTE
    max_failed_logins: int = sec.DEFAULT_MAX_FAILED_LOGINS
    lockout_minutes: int = sec.DEFAULT_LOCKOUT_MINUTES
    deletion_grace_days: int = sec.DEFAULT_DELETION_GRACE_DAYS
    export_download_ttl_hours: int = sec.DEFAULT_EXPORT_DOWNLOAD_TTL_HOURS
    allow_ws_query_token: bool = sec.DEFAULT_ALLOW_WS_QUERY_TOKEN
    require_admin_2fa: bool = sec.DEFAULT_REQUIRE_ADMIN_2FA
    launch_crash_free_halt_pct: float = ld.DEFAULT_LAUNCH_CRASH_FREE_HALT_PCT
    api_p95_read_budget_ms: int = ld.DEFAULT_API_P95_READ_BUDGET_MS
    api_p95_write_budget_ms: int = ld.DEFAULT_API_P95_WRITE_BUDGET_MS
    telemetry_retention_days: int = ld.DEFAULT_TELEMETRY_RETENTION_DAYS

    @field_validator(
        "llm_provider", "clip_provider", "chat_provider",
        "moderation_provider", "push_provider", "billing_provider", "auth_provider",
        mode="before",
    )
    @classmethod
    def validate_provider_choice(cls, value: str, info: ValidationInfo) -> str:
        """Restrict configured provider modes to documented allowlists."""
        field_name = info.field_name or "provider"
        allowed = _PROVIDER_CHOICES[field_name]
        normalized = str(value).strip().lower()
        if normalized not in allowed:
            raise InvalidConfigurationOptionError(field_name, allowed)
        return normalized

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        """Accept either a JSON array or comma-separated list of CORS origins."""
        if isinstance(value, list):
            return [str(item).strip() for item in value if str(item).strip()]
        stripped = value.strip()
        if not stripped:
            return []
        if stripped.startswith("["):
            parsed = json.loads(stripped)
            if isinstance(parsed, list):
                return [str(item).strip() for item in parsed if str(item).strip()]
        return [item.strip() for item in stripped.split(",") if item.strip()]

    def _billing_snapshot(self) -> bd.BillingSettingsSnapshot:
        return bd.BillingSettingsSnapshot(
            billing_provider=self.billing_provider, razorpay_key_id=self.razorpay_key_id,
            razorpay_key_secret=self.razorpay_key_secret, revenuecat_api_key=self.revenuecat_api_key,
            platform_commission_bps=self.platform_commission_bps, gst_on_commission_bps=self.gst_on_commission_bps,
            gst_tcs_bps=self.gst_tcs_bps, tds_194o_bps=self.tds_194o_bps,
            tds_194o_non_pan_bps=self.tds_194o_non_pan_bps,
            tds_194o_annual_exemption_paise=self.tds_194o_annual_exemption_paise,
            payout_settlement_days=self.payout_settlement_days,
        )

    def _security_snapshot(self) -> sec.SecuritySettingsSnapshot:
        return sec.SecuritySettingsSnapshot(
            auth_provider=self.auth_provider, auth_jwks_url=self.auth_jwks_url,
            auth_issuer=self.auth_issuer, auth_audience=self.auth_audience,
            webauthn_rp_id=self.webauthn_rp_id, webauthn_origin=self.webauthn_origin,
            rate_limit_auth_per_minute=self.rate_limit_auth_per_minute,
            max_failed_logins=self.max_failed_logins, lockout_minutes=self.lockout_minutes,
            deletion_grace_days=self.deletion_grace_days, export_download_ttl_hours=self.export_download_ttl_hours,
        )

    @model_validator(mode="after")
    def validate_production_safety(self) -> "Settings":
        """Fail closed when bounds or unsafe dev defaults are present in production."""
        billing_cfg, security_cfg = self._billing_snapshot(), self._security_snapshot()
        launch_cfg = ld.LaunchSettingsSnapshot(
            launch_crash_free_halt_pct=self.launch_crash_free_halt_pct,
            api_p95_read_budget_ms=self.api_p95_read_budget_ms,
            api_p95_write_budget_ms=self.api_p95_write_budget_ms,
            telemetry_retention_days=self.telemetry_retention_days,
        )
        bounds_errors = (
            bd.collect_billing_bounds_violations(billing_cfg)
            + sec.collect_security_bounds_violations(security_cfg)
            + ld.collect_launch_bounds_violations(launch_cfg)
        )
        if self.environment.strip().lower() != "production":
            if bounds_errors:
                raise ConfigurationValidationError("bounds", bounds_errors)
            return self

        violations: list[str] = []
        if not self.secret_key or self.secret_key == _DEFAULT_SECRET_KEY or len(self.secret_key) < 32:
            violations.append("secret_key must be overridden with a >=32 character secret")
        if not self.razorpay_webhook_secret or self.razorpay_webhook_secret == _DEFAULT_RAZORPAY_SECRET:
            violations.append("razorpay_webhook_secret must not use the dev default")
        if not self.revenuecat_webhook_auth or self.revenuecat_webhook_auth == _DEFAULT_REVENUECAT_AUTH:
            violations.append("revenuecat_webhook_auth must not use the dev default")
        if not self.cors_origins or any(origin.strip() == "*" for origin in self.cors_origins):
            violations.append("cors_origins must be explicit and cannot contain wildcard '*'")
        if self.food_provider.strip().lower() == "demo":
            violations.append("food_provider cannot be 'demo' in production")
        if self.database_url.strip().lower().startswith("sqlite"):
            violations.append("database_url cannot use SQLite in production")
        if self.clip_provider == "mux" and not (self.mux_token_id.strip() and self.mux_token_secret.strip() and self.mux_webhook_secret.strip()):
            violations.append("Mux credentials and webhook secret are required when clip_provider='mux'")
        if self.chat_provider == "stream_chat" and not (self.stream_chat_api_key.strip() and self.stream_chat_api_secret.strip()):
            violations.append("Stream Chat API credentials are required when chat_provider='stream_chat'")
        if not (self.grievance_officer_name.strip() and self.grievance_officer_email.strip() and self.grievance_officer_address.strip()):
            violations.append("grievance_officer contact fields must not be empty in production")
        if self.push_provider == "onesignal" and not (self.onesignal_app_id.strip() and self.onesignal_api_key.strip()):
            violations.append("OneSignal app_id and api_key are required when push_provider='onesignal'")
        if self.notifications_daily_cap_hard_limit < 1:
            violations.append("notifications_daily_cap_hard_limit must be >= 1 in production")
        violations.extend(bd.collect_billing_production_violations(billing_cfg))
        violations.extend(sec.collect_security_production_violations(security_cfg))
        violations.extend(ld.collect_launch_production_violations(launch_cfg))
        if violations:
            raise ConfigurationValidationError("production", violations)
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
