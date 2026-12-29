"""Deterministic integer-paise India tax and commission calculator for marketplace settlements."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Final

from app.core.config import Settings, get_settings
from app.core.errors import VitalAppError

CA_VERIFICATION_NOTICE: Final[str] = (
    "Pending Chartered Accountant (CA) legal/tax sign-off before enabling live coach payouts "
    "(Sec 194-O TDS / CGST Sec 52 TCS)."
)


@dataclass(frozen=True, slots=True)
class TaxBreakdown:
    """Immutable integer-paise breakdown of marketplace commission, GST, TCS, and TDS Sec 194-O."""

    gross_paise: int
    commission_paise: int
    gst_on_commission_paise: int
    gst_tcs_paise: int
    tds_194o_paise: int
    net_payout_paise: int
    pan_verified: bool
    tds_194o_applied_bps: int
    tds_194o_exempt_applied: bool
    platform_commission_bps: int
    gst_on_commission_bps: int
    gst_tcs_bps: int
    tds_194o_annual_exemption_paise: int
    cumulative_coach_gross_paise: int
    ca_verification_notice: str = CA_VERIFICATION_NOTICE

    @property
    def platform_commission_paise(self) -> int:
        return self.commission_paise

    def to_dict(self) -> dict[str, Any]:
        """Serialize tax breakdown fields for Invoice, Payout, and API responses."""
        return {
            "gross_paise": self.gross_paise,
            "commission_paise": self.commission_paise,
            "platform_commission_paise": self.commission_paise,
            "gst_on_commission_paise": self.gst_on_commission_paise,
            "gst_tcs_paise": self.gst_tcs_paise,
            "tds_194o_paise": self.tds_194o_paise,
            "net_payout_paise": self.net_payout_paise,
            "pan_verified": self.pan_verified,
            "tds_194o_applied_bps": self.tds_194o_applied_bps,
            "tds_194o_exempt_applied": self.tds_194o_exempt_applied,
            "platform_commission_bps": self.platform_commission_bps,
            "gst_on_commission_bps": self.gst_on_commission_bps,
            "gst_tcs_bps": self.gst_tcs_bps,
            "tds_194o_annual_exemption_paise": self.tds_194o_annual_exemption_paise,
            "cumulative_coach_gross_paise": self.cumulative_coach_gross_paise,
            "ca_verification_notice": self.ca_verification_notice,
        }


def _bps_amount(amount_paise: int, bps: int) -> int:
    """Compute half-up integer-paise amount from basis points (1 bps = 0.01%)."""
    if amount_paise <= 0 or bps <= 0:
        return 0
    return (amount_paise * bps + 5_000) // 10_000


def compute_commission_and_taxes(
    *,
    gross_paise: int,
    pan_verified: bool,
    cumulative_coach_gross_paise: int = 0,
    settings: Settings | None = None,
) -> TaxBreakdown:
    """Compute deterministic marketplace commission, GST on commission, CGST Sec 52 TCS, and Sec 194-O TDS."""
    if isinstance(gross_paise, bool) or gross_paise < 0:
        raise VitalAppError(
            status_code=422,
            error_code="invalid_gross_amount",
            title="Invalid Gross Amount",
            detail="gross_paise must be a non-negative integer.",
        )
    if isinstance(cumulative_coach_gross_paise, bool) or cumulative_coach_gross_paise < 0:
        raise VitalAppError(
            status_code=422,
            error_code="invalid_cumulative_gross",
            title="Invalid Cumulative Gross",
            detail="cumulative_coach_gross_paise must be a non-negative integer.",
        )

    cfg = settings or get_settings()
    commission_paise = _bps_amount(gross_paise, cfg.platform_commission_bps)
    gst_on_commission_paise = _bps_amount(commission_paise, cfg.gst_on_commission_bps)
    gst_tcs_paise = _bps_amount(gross_paise, cfg.gst_tcs_bps)

    if gross_paise == 0:
        tds_194o_paise, applied_bps, exempt_applied = 0, 0, bool(pan_verified)
    elif not pan_verified:
        applied_bps = cfg.tds_194o_non_pan_bps
        exempt_applied = False
        tds_194o_paise = _bps_amount(gross_paise, applied_bps)
    elif cumulative_coach_gross_paise + gross_paise <= cfg.tds_194o_annual_exemption_paise:
        applied_bps = 0
        exempt_applied = True
        tds_194o_paise = 0
    else:
        applied_bps = cfg.tds_194o_bps
        exempt_applied = False
        tds_194o_paise = _bps_amount(gross_paise, applied_bps)

    total_deductions = commission_paise + gst_on_commission_paise + gst_tcs_paise + tds_194o_paise
    if total_deductions > gross_paise:
        raise VitalAppError(
            status_code=422,
            error_code="tax_deductions_exceed_gross",
            title="Tax Deductions Exceed Gross",
            detail="Configured commission and withholding deductions exceed gross transaction amount.",
        )

    net_payout_paise = gross_paise - total_deductions
    if (
        commission_paise
        + gst_on_commission_paise
        + gst_tcs_paise
        + tds_194o_paise
        + net_payout_paise
        != gross_paise
    ):
        raise VitalAppError(
            status_code=500,
            error_code="tax_balance_invariant_failed",
            title="Tax Balance Invariant Failed",
            detail="Computed tax components do not sum to gross_paise.",
        )

    return TaxBreakdown(
        gross_paise=gross_paise,
        commission_paise=commission_paise,
        gst_on_commission_paise=gst_on_commission_paise,
        gst_tcs_paise=gst_tcs_paise,
        tds_194o_paise=tds_194o_paise,
        net_payout_paise=net_payout_paise,
        pan_verified=bool(pan_verified),
        tds_194o_applied_bps=applied_bps,
        tds_194o_exempt_applied=exempt_applied,
        platform_commission_bps=cfg.platform_commission_bps,
        gst_on_commission_bps=cfg.gst_on_commission_bps,
        gst_tcs_bps=cfg.gst_tcs_bps,
        tds_194o_annual_exemption_paise=cfg.tds_194o_annual_exemption_paise,
        cumulative_coach_gross_paise=cumulative_coach_gross_paise,
    )
