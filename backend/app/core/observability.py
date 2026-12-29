"""Optional Sentry observability initialization with health/PII scrubbing."""

import re
from typing import Any, Final

from app.core.config import Settings

_EMAIL_RE: Final[re.Pattern[str]] = re.compile(
    r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"
)
_PHONE_RE: Final[re.Pattern[str]] = re.compile(r"(?<!\w)(?:\+?\d[\d\s\-()]{7,}\d)(?!\w)")

_SENSITIVE_HEADERS: Final[frozenset[str]] = frozenset(
    {
        "authorization",
        "cookie",
        "set-cookie",
        "x-api-key",
        "x-auth-token",
        "x-razorpay-signature",
    }
)

_SENSITIVE_KEYS: Final[frozenset[str]] = frozenset(
    {
        "access_token",
        "authorization",
        "backup_codes",
        "bmi",
        "bmr_kcal",
        "body_fat_pct",
        "body_measurements",
        "calories",
        "carbs_g",
        "challenge",
        "credential_id",
        "date_of_birth",
        "detected_hints",
        "dietary_restrictions",
        "dob",
        "email",
        "fat_g",
        "fibre_g",
        "food",
        "foods",
        "health_metrics",
        "height_cm",
        "image",
        "image_base64",
        "ip_address",
        "location_city",
        "meal",
        "meal_items",
        "meals",
        "measurements",
        "media",
        "mfa_challenge_token",
        "micronutrients",
        "muscle_mass_kg",
        "pan_number",
        "password",
        "password_hash",
        "phone",
        "photo",
        "private_key",
        "protein_g",
        "public_key",
        "raw_bytes",
        "refresh_token",
        "secret",
        "step_up_token",
        "tdee_kcal",
        "token",
        "totp_secret",
        "waist_cm",
        "weight_kg",
    }
)


def _scrub_string(value: str) -> str:
    cleaned = _EMAIL_RE.sub("[REDACTED_EMAIL]", value)
    return _PHONE_RE.sub("[REDACTED_PHONE]", cleaned)


def _scrub_value(value: Any, *, key_name: str | None = None) -> Any:  # noqa: ANN401 — Sentry event payloads are arbitrary nested JSON trees
    if key_name is not None and key_name.lower() in _SENSITIVE_KEYS:
        return "[REDACTED]"
    if isinstance(value, dict):
        return {k: _scrub_value(v, key_name=str(k)) for k, v in value.items()}
    if isinstance(value, list):
        return [_scrub_value(item) for item in value]
    if isinstance(value, str):
        return _scrub_string(value)
    return value


def scrub_sentry_event(
    event: dict[str, Any],  # noqa: ANN401 — Sentry SDK Event dict
    hint: dict[str, Any] | None = None,  # noqa: ANN401, ARG001 — Sentry SDK Hint dict
) -> dict[str, Any]:
    """Strip health metrics, food logs, photos, auth headers, and email/phone PII from events."""
    request = event.get("request")
    if isinstance(request, dict):
        headers = request.get("headers")
        if isinstance(headers, dict):
            request["headers"] = {
                k: ("[REDACTED]" if str(k).lower() in _SENSITIVE_HEADERS else _scrub_string(str(v)))
                for k, v in headers.items()
            }
        if "data" in request:
            request["data"] = _scrub_value(request["data"])
        if "query_string" in request and isinstance(request["query_string"], str):
            request["query_string"] = _scrub_string(request["query_string"])

    user = event.get("user")
    if isinstance(user, dict):
        scrubbed_user: dict[str, Any] = {}
        if "id" in user:
            scrubbed_user["id"] = user["id"]
        for k, v in user.items():
            if str(k).lower() in {"email", "phone", "username", "ip_address", "name"}:
                scrubbed_user[k] = "[REDACTED]"
            elif k != "id":
                scrubbed_user[k] = _scrub_value(v, key_name=str(k))
        event["user"] = scrubbed_user

    for section in ("extra", "contexts", "tags"):
        if section in event:
            event[section] = _scrub_value(event[section])

    breadcrumbs = event.get("breadcrumbs")
    if isinstance(breadcrumbs, dict) and isinstance(breadcrumbs.get("values"), list):
        breadcrumbs["values"] = [_scrub_value(b) for b in breadcrumbs["values"]]

    return event


def init_sentry(settings: Settings) -> bool:
    """Initialize Sentry SDK only when VITAL_SENTRY_DSN is configured."""
    if not settings.sentry_dsn or not settings.sentry_dsn.strip():
        return False

    import sentry_sdk
    from sentry_sdk.integrations.fastapi import FastApiIntegration

    sentry_sdk.init(
        dsn=settings.sentry_dsn.strip(),
        environment=settings.environment,
        send_default_pii=False,
        integrations=[FastApiIntegration()],
        before_send=scrub_sentry_event,
        traces_sample_rate=0.1 if settings.environment.strip().lower() == "production" else 0.0,
    )
    return True
