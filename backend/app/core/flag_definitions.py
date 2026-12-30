"""Default feature flag catalog and environment defaults for VITAL."""

from dataclasses import dataclass
from typing import Final


@dataclass(frozen=True, slots=True)
class FlagDefinition:
    """Default metadata for a runtime feature flag."""

    key: str
    description: str


DEFAULT_FLAG_DEFINITIONS: Final[tuple[FlagDefinition, ...]] = (
    FlagDefinition(
        key="photo_food_estimation",
        description="Enable camera-assisted meal recognition and portion estimation",
    ),
    FlagDefinition(
        key="demo_food_provider",
        description="Allow demo food recognition provider in non-production environments",
    ),
    FlagDefinition(
        key="vita_voice",
        description="Enable VITA voice listening and speech prompt controls",
    ),
    FlagDefinition(
        key="self_serve_plan_activation",
        description="Allow self-serve plan activation only in explicit dev test mode",
    ),
    FlagDefinition(
        key="open_food_facts_lookup",
        description="Allow Open Food Facts v2 barcode lookup when missing from local catalog",
    ),
    FlagDefinition(
        key="photo_food_assist_only",
        description="Keep photo food estimation in manual-first Assist mode until 500-photo benchmark passes",
    ),
    FlagDefinition(
        key="smart_hydration_reminders",
        description="Suppress redundant hydration reminders after logs and enforce quiet-hour/daily caps",
    ),
    FlagDefinition(
        key="wearable_health_sync",
        description="Allow consented wearable/OS step, workout, and sleep summary import",
    ),
    FlagDefinition(
        key="form_lens_spike",
        description="Enable experimental opt-in on-device Form Lens pose feedback spike (EAS Dev Build only)",
    ),
    FlagDefinition(
        key="social_v2_crews",
        description="Enable Social v2 Crews, Crew Sprints, handicap Battles, and Message Requests",
    ),
    FlagDefinition(
        key="social_clips_external",
        description="Enable external video clip media provider such as Mux outside local dev",
    ),
    FlagDefinition(
        key="stream_chat_sdk",
        description="Enable optional Stream Chat SDK transport adapter when configured",
    ),
    FlagDefinition(
        key="social_moderation_auto_filter",
        description="Enable deterministic wellbeing auto-filter and feed down-ranking on Pulse",
    ),
    FlagDefinition(
        key="notifications_global_kill_switch",
        description="Emergency kill switch halting outbound adaptive and push notifications",
    ),
    FlagDefinition(
        key="notifications_push_enabled",
        description="Allow outbound push notification dispatch through the configured push provider",
    ),
    FlagDefinition(
        key="gamification_seasons_leagues",
        description="Enable seasonal progression and non-shaming opt-in Weekly Leagues",
    ),
    FlagDefinition(
        key="daily_drop_enabled",
        description="Enable bounded 1-per-local-day Daily Drop appreciation claims",
    ),
    FlagDefinition(
        key="flex_card_skia",
        description="Enable Skia-rendered privacy-safe Flex Card sharing and export metadata",
    ),
    FlagDefinition(
        key="widgets_live_activities",
        description="Enable privacy-safe home-screen Widgets and Live Activities summary snapshots",
    ),
    FlagDefinition(
        key="billing_checkout",
        description="Enable multi-rail membership and marketplace checkout workflows",
    ),
    FlagDefinition(
        key="coach_marketplace",
        description="Enable ethical verified coach discovery, offers, and verified reviews",
    ),
    FlagDefinition(
        key="coach_hub",
        description="Enable consented coach hub workspace, check-ins, and VITA Coach Assist drafts",
    ),
    FlagDefinition(
        key="coach_payouts",
        description="Enable double-entry marketplace ledger, India tax withholding, and coach payouts",
    ),
    FlagDefinition(
        key="passkey_auth",
        description="Enable WebAuthn / FIDO2 passkey registration and passwordless sign-in",
    ),
    FlagDefinition(
        key="totp_2fa",
        description="Enable TOTP authenticator two-factor authentication and recovery codes",
    ),
    FlagDefinition(
        key="otp_magic_link",
        description="Enable email/phone OTP and magic-link passwordless authentication challenges",
    ),
    FlagDefinition(
        key="oauth_social_login",
        description="Enable OAuth/OIDC federated social login providers when configured",
    ),
    FlagDefinition(
        key="apple_signin_enabled",
        description="Enable Sign in with Apple federated login on supported iOS/web builds",
    ),
    FlagDefinition(
        key="security_rate_limits",
        description="Enforce sliding-window auth rate limits and brute-force lockout protection",
    ),
    FlagDefinition(
        key="async_dpdp_jobs",
        description="Track durable DPDP export bundles and grace-period deletion lifecycle metadata",
    ),
    FlagDefinition(
        key="biometric_app_lock",
        description="Allow device-level biometric re-entry app lock on supported native builds",
    ),
    FlagDefinition(
        key="telemetry_ingestion_enabled",
        description="Enable consent-gated pseudonymous product telemetry ingestion",
    ),
    FlagDefinition(
        key="wellbeing_pulse_enabled",
        description="Enable opt-in 2-question calm Wellbeing Pulse check-ins",
    ),
    FlagDefinition(
        key="staged_rollout_gate_enabled",
        description="Enforce staged rollout crash-free and API latency halt gates",
    ),
    FlagDefinition(
        key="locale_switcher_enabled",
        description="Enable in-app en/hi/ta language switcher with equal UX parity",
    ),
)


def default_enabled_for_env(key: str, environment: str, fallback: bool = False) -> bool:
    """Resolve the built-in environment default for a feature flag key."""
    env = environment.strip().lower()
    defaults: dict[str, bool] = {
        "photo_food_estimation": True,
        "demo_food_provider": env != "production",
        "vita_voice": True,
        "self_serve_plan_activation": env in {"test", "dev_test", "dev-test"},
        "open_food_facts_lookup": env != "production",
        "photo_food_assist_only": True,
        "smart_hydration_reminders": True,
        "wearable_health_sync": True,
        "form_lens_spike": False,
        "social_v2_crews": True,
        "social_clips_external": False,
        "stream_chat_sdk": False,
        "social_moderation_auto_filter": True,
        "notifications_global_kill_switch": False,
        "notifications_push_enabled": True,
        "gamification_seasons_leagues": True,
        "daily_drop_enabled": True,
        "flex_card_skia": True,
        "widgets_live_activities": False,
        "billing_checkout": True,
        "coach_marketplace": True,
        "coach_hub": True,
        "coach_payouts": True,
        "passkey_auth": True,
        "totp_2fa": True,
        "otp_magic_link": True,
        "oauth_social_login": False,
        "apple_signin_enabled": False,
        "security_rate_limits": True,
        "async_dpdp_jobs": True,
        "biometric_app_lock": True,
        "telemetry_ingestion_enabled": True,
        "wellbeing_pulse_enabled": True,
        "staged_rollout_gate_enabled": True,
        "locale_switcher_enabled": True,
    }
    return defaults.get(key, fallback)
