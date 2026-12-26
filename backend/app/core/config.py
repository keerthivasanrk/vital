"""Application settings loaded from environment variables."""

import json
from functools import lru_cache
from typing import Annotated, Final

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

_DEFAULT_SECRET_KEY: Final[str] = "dev-secret-change-in-production-min-32-chars"
_DEFAULT_RAZORPAY_SECRET: Final[str] = "dev-razorpay-webhook-secret"
_DEFAULT_REVENUECAT_AUTH: Final[str] = "dev-revenuecat-auth"
_DEFAULT_CORS_ORIGINS: Final[list[str]] = [
    "http://localhost:3001",
    "http://localhost:8081",
]


class Settings(BaseSettings):
    """Typed application settings parsed from VITAL_* environment variables."""

    model_config = SettingsConfigDict(env_prefix="VITAL_", env_file=".env", extra="ignore")

    app_name: str = "VITAL API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    # Defaults to local SQLite for zero-friction dev/test; override with PostgreSQL URL in production.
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

    @field_validator("llm_provider", mode="before")
    @classmethod
    def validate_llm_provider(cls, value: str) -> str:
        """Restrict llm_provider to supported deterministic/OpenAI/Gemini modes."""
        normalized = str(value).strip().lower()
        if normalized not in {"deterministic", "openai", "gemini"}:
            raise ValueError("llm_provider must be one of: deterministic, openai, gemini")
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

    @model_validator(mode="after")
    def validate_production_safety(self) -> "Settings":
        """Fail closed when unsafe dev defaults are present in production."""
        if self.environment.strip().lower() != "production":
            return self

        violations: list[str] = []
        if not self.secret_key or self.secret_key == _DEFAULT_SECRET_KEY or len(self.secret_key) < 32:
            violations.append("secret_key must be overridden with a >=32 character secret")
        if (
            not self.razorpay_webhook_secret
            or self.razorpay_webhook_secret == _DEFAULT_RAZORPAY_SECRET
        ):
            violations.append("razorpay_webhook_secret must not use the dev default")
        if (
            not self.revenuecat_webhook_auth
            or self.revenuecat_webhook_auth == _DEFAULT_REVENUECAT_AUTH
        ):
            violations.append("revenuecat_webhook_auth must not use the dev default")
        if not self.cors_origins or any(origin.strip() == "*" for origin in self.cors_origins):
            violations.append("cors_origins must be explicit and cannot contain wildcard '*'")
        if self.food_provider.strip().lower() == "demo":
            violations.append("food_provider cannot be 'demo' in production")
        if self.database_url.strip().lower().startswith("sqlite"):
            violations.append("database_url cannot use SQLite in production")

        if violations:
            raise ValueError(
                "Invalid production configuration: " + "; ".join(violations)
            )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()

