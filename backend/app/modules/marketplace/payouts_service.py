"""Coach earnings aggregation and feature-flag-gated T+7 payout release/hold workflows."""

from __future__ import annotations

from enum import StrEnum
from typing import Any, Literal, assert_never

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import ensure_utc, format_utc_iso, new_uuid, utcnow
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event, record_audit
from app.modules.marketplace.coach_hub_actions import ensure_coach_hub_enabled
from app.modules.marketplace.ledger_service import LedgerLine, record_journal_entries
from app.modules.marketplace.models import CoachProfile
from app.modules.marketplace.models_ledger import Invoice, Payout
from app.modules.marketplace.tax_calculator import CA_VERIFICATION_NOTICE


class PayoutActionKind(StrEnum):
    """Supported admin payout moderation actions."""

    RELEASE = "release"
    HOLD = "hold"


def serialize_payout(payout: Payout) -> dict[str, Any]:
    """Serialize Payout record with full India tax withholding breakdown and settlement window."""
    return {
        "id": payout.id, "coach_id": payout.coach_id, "coach_user_id": payout.coach_user_id,
        "coach_label": payout.coach_label, "currency": payout.currency,
        "gross_amount_paise": payout.gross_amount_paise,
        "platform_commission_paise": payout.platform_commission_paise,
        "gst_on_commission_paise": payout.gst_on_commission_paise,
        "gst_tcs_paise": payout.gst_tcs_paise, "tds_194o_paise": payout.tds_194o_paise,
        "net_payout_paise": payout.net_payout_paise, "status": payout.status,
        "provider": payout.provider, "provider_payout_id": payout.provider_payout_id,
        "tax_breakdown": dict(payout.tax_breakdown_json or {}),
        "eligible_at": format_utc_iso(payout.eligible_at),
        "settled_at": format_utc_iso(payout.settled_at),
        "created_at": format_utc_iso(payout.created_at),
    }


def serialize_invoice(invoice: Invoice) -> dict[str, Any]:
    """Serialize GST Invoice with SAC 999293 and seller disclosure details."""
    return {
        "id": invoice.id, "invoice_number": invoice.invoice_number, "invoice_kind": invoice.invoice_kind,
        "user_id": invoice.user_id, "coach_id": invoice.coach_id, "enrollment_id": invoice.enrollment_id,
        "payment_transaction_id": invoice.payment_transaction_id, "recipient_name": invoice.recipient_name,
        "currency": invoice.currency, "subtotal_paise": invoice.subtotal_paise,
        "tax_paise": invoice.tax_paise, "total_paise": invoice.total_paise,
        "tax_details": dict(invoice.tax_details_json or {}), "status": invoice.status,
        "issued_at": format_utc_iso(invoice.issued_at),
    }


def get_coach_earnings_summary(db: Session, coach: CoachProfile) -> dict[str, Any]:
    """Aggregate gross, commission, GST, Sec 194-O TDS, pending/settled payouts, and invoices."""
    ensure_coach_hub_enabled(db)
    payouts = db.scalars(select(Payout).where(Payout.coach_id == coach.id).order_by(desc(Payout.created_at))).all()
    invoices = db.scalars(select(Invoice).where(Invoice.coach_id == coach.id).order_by(desc(Invoice.issued_at))).all()
    active = [p for p in payouts if p.status != "voided"]
    pending = [p for p in active if p.status in {"pending", "held"}]
    settled = [p for p in active if p.status == "settled"]
    voided = [p for p in payouts if p.status == "voided"]
    return {
        "coach_id": coach.id, "currency": "INR", "pan_verified": bool(coach.pan_verified),
        "pan_last4": coach.pan_last4, "gstin": coach.gstin,
        "payouts_enabled": is_enabled(db, "coach_payouts", default=True),
        "ca_verification_notice": CA_VERIFICATION_NOTICE,
        "summary": {
            "gross_amount_paise": sum(p.gross_amount_paise for p in active),
            "platform_commission_paise": sum(p.platform_commission_paise for p in active),
            "gst_on_commission_paise": sum(p.gst_on_commission_paise for p in active),
            "gst_tcs_paise": sum(p.gst_tcs_paise for p in active),
            "tds_194o_paise": sum(p.tds_194o_paise for p in active),
            "net_earnings_paise": sum(p.net_payout_paise for p in active),
            "pending_payout_paise": sum(p.net_payout_paise for p in pending),
            "settled_payout_paise": sum(p.net_payout_paise for p in settled),
            "voided_gross_paise": sum(p.gross_amount_paise for p in voided),
            "payout_count": len(payouts), "invoice_count": len(invoices),
        },
        "payouts": [serialize_payout(p) for p in payouts],
        "invoices": [serialize_invoice(inv) for inv in invoices],
    }


def release_or_hold_payout(
    db: Session, *, admin_user_id: str, payout_id: str, action: Literal["release", "hold"], note: str = "",
) -> dict[str, Any]:
    """Release (settling balanced ledger journal) or hold a pending coach payout under coach_payouts flag."""
    if not is_enabled(db, "coach_payouts", default=True):
        raise VitalAppError(status_code=403, error_code="coach_payouts_disabled", title="Coach Payouts Disabled", detail="Coach payouts are currently disabled by the coach_payouts feature flag.")
    try:
        parsed = PayoutActionKind(action.strip().lower())
    except ValueError as exc:
        raise VitalAppError(status_code=422, error_code="invalid_payout_action", title="Invalid Payout Action", detail=f"Unsupported payout action: {action!r}.") from exc

    payout = db.get(Payout, payout_id)
    if payout is None:
        raise VitalAppError(status_code=404, error_code="payout_not_found", title="Payout Not Found", detail="Payout record not found.")
    if payout.status == "voided":
        raise VitalAppError(status_code=409, error_code="payout_voided", title="Payout Voided", detail="Cannot modify a voided payout.")
    if payout.status == "settled":
        raise VitalAppError(status_code=409, error_code="payout_already_settled", title="Payout Already Settled", detail="This payout has already been settled.")

    now = utcnow()
    breakdown = dict(payout.tax_breakdown_json or {})
    breakdown["last_admin_action"], breakdown["last_admin_note"] = parsed.value, note

    match parsed:
        case PayoutActionKind.HOLD:
            payout.status, payout.tax_breakdown_json = "held", breakdown
            record_audit(db, actor_user_id=admin_user_id, action="PAYOUT_HELD", target_type="payout", target_id=payout.id, details={"coach_id": payout.coach_id, "net_payout_paise": payout.net_payout_paise, "note": note})
        case PayoutActionKind.RELEASE:
            eligible_utc = ensure_utc(payout.eligible_at)
            early_release = bool(eligible_utc is not None and eligible_utc > now)
            provider_payout_id = payout.provider_payout_id or f"pout_{payout.provider}_{payout.id.replace('-', '')[:16]}"
            journal_id = new_uuid()
            if payout.net_payout_paise > 0:
                record_journal_entries(
                    db, journal_id=journal_id,
                    lines=[
                        LedgerLine("liability:coach_payable", "debit", payout.net_payout_paise, f"Release payout {payout.id}", f"payout:{payout.id}:release:debit"),
                        LedgerLine("asset:bank_payout", "credit", payout.net_payout_paise, f"Bank payout {provider_payout_id}", f"payout:{payout.id}:release:credit"),
                    ],
                    currency=payout.currency, user_id=payout.coach_user_id, coach_id=payout.coach_id,
                    payout_id=payout.id, reference_type="payout_settlement", reference_id=payout.id, commit=False,
                )
            payout.status, payout.settled_at, payout.provider_payout_id = "settled", now, provider_payout_id
            breakdown["settlement_journal_id"], breakdown["early_admin_release"] = journal_id, early_release
            payout.tax_breakdown_json = breakdown
            record_audit(db, actor_user_id=admin_user_id, action="PAYOUT_SETTLED", target_type="payout", target_id=payout.id, details={"coach_id": payout.coach_id, "net_payout_paise": payout.net_payout_paise, "provider_payout_id": provider_payout_id, "journal_id": journal_id, "early_admin_release": early_release, "note": note})
            emit_event(db, event_type="PAYOUT_SETTLED", aggregate_type="payout", aggregate_id=payout.id, payload={"coach_id": payout.coach_id, "net_payout_paise": payout.net_payout_paise, "provider_payout_id": provider_payout_id})
        case unreachable:
            assert_never(unreachable)

    db.commit()
    db.refresh(payout)
    return serialize_payout(payout)
