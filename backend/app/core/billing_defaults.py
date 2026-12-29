"""Default billing, marketplace commission, and India tax configuration constants and validators."""

from dataclasses import dataclass
from typing import Final

BILLING_PROVIDER_CHOICES: Final[tuple[str, ...]] = (
    "sandbox",
    "razorpay",
    "revenuecat",
    "dual",
)
DEFAULT_BILLING_PROVIDER: Final[str] = "sandbox"
DEFAULT_PLATFORM_COMMISSION_BPS: Final[int] = 1500
DEFAULT_GST_ON_COMMISSION_BPS: Final[int] = 1800
DEFAULT_GST_TCS_BPS: Final[int] = 50
DEFAULT_TDS_194O_BPS: Final[int] = 10
DEFAULT_TDS_194O_NON_PAN_BPS: Final[int] = 500
DEFAULT_TDS_194O_ANNUAL_EXEMPTION_PAISE: Final[int] = 50_000_000
DEFAULT_PAYOUT_SETTLEMENT_DAYS: Final[int] = 7
MAX_BASIS_POINTS: Final[int] = 10_000
MAX_SETTLEMENT_DAYS: Final[int] = 90


@dataclass(frozen=True, slots=True)
class BillingSettingsSnapshot:
    """Typed snapshot of billing configuration passed to pure validation checks."""

    billing_provider: str
    razorpay_key_id: str
    razorpay_key_secret: str
    revenuecat_api_key: str
    platform_commission_bps: int
    gst_on_commission_bps: int
    gst_tcs_bps: int
    tds_194o_bps: int
    tds_194o_non_pan_bps: int
    tds_194o_annual_exemption_paise: int
    payout_settlement_days: int


def collect_billing_bounds_violations(cfg: BillingSettingsSnapshot) -> list[str]:
    """Validate commission, GST/TCS, TDS Sec 194-O basis points, exemption, and settlement bounds."""
    violations: list[str] = []
    bps_fields = (
        ("platform_commission_bps", cfg.platform_commission_bps),
        ("gst_on_commission_bps", cfg.gst_on_commission_bps),
        ("gst_tcs_bps", cfg.gst_tcs_bps),
        ("tds_194o_bps", cfg.tds_194o_bps),
        ("tds_194o_non_pan_bps", cfg.tds_194o_non_pan_bps),
    )
    for name, value in bps_fields:
        if value < 0 or value > MAX_BASIS_POINTS:
            violations.append(f"{name} must be between 0 and {MAX_BASIS_POINTS} bps")
    if cfg.tds_194o_non_pan_bps < cfg.tds_194o_bps:
        violations.append("tds_194o_non_pan_bps must be >= tds_194o_bps")
    if cfg.tds_194o_annual_exemption_paise < 0:
        violations.append("tds_194o_annual_exemption_paise must be >= 0")
    if cfg.payout_settlement_days < 0 or cfg.payout_settlement_days > MAX_SETTLEMENT_DAYS:
        violations.append(f"payout_settlement_days must be between 0 and {MAX_SETTLEMENT_DAYS}")
    return violations


def collect_billing_production_violations(cfg: BillingSettingsSnapshot) -> list[str]:
    """Validate fail-closed billing requirements when environment is production."""
    violations = collect_billing_bounds_violations(cfg)
    provider = cfg.billing_provider.strip().lower()
    if provider == "sandbox":
        violations.append("billing_provider cannot be 'sandbox' in production")
    if provider in {"razorpay", "dual"} and (
        not cfg.razorpay_key_id.strip() or not cfg.razorpay_key_secret.strip()
    ):
        violations.append(
            "Razorpay razorpay_key_id and razorpay_key_secret are required for billing_provider"
        )
    if provider in {"revenuecat", "dual"} and not cfg.revenuecat_api_key.strip():
        violations.append("RevenueCat revenuecat_api_key is required for billing_provider")
    return violations
