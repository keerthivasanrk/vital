"""Application settings loaded from environment variables."""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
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

    secret_key: str = "dev-secret-change-in-production-min-32-chars"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 30
    capture_nonce_expire_minutes: int = 15

    minimum_adult_age: int = 18
    razorpay_webhook_secret: str = "dev-razorpay-webhook-secret"
    revenuecat_webhook_auth: str = "dev-revenuecat-auth"


@lru_cache
def get_settings() -> Settings:
    return Settings()

