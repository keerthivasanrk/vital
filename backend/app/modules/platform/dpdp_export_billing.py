"""Phase 8 Billing, Payment, Invoice, Payout, and Ledger sections for DPDP export."""

from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.modules.marketplace.models_ledger import Invoice, LedgerEntry, Payout
from app.modules.platform.models import PaymentTransaction
from app.modules.platform.models_billing import Entitlement, PaymentEvent, Plan


def build_billing_and_ledger_export_sections(
    db: Session, user_id: str, coach_id: str | None
) -> dict[str, Any]:
    """Serialize plans, entitlements, payments, invoices, payouts, and ledger rows."""
    plans = db.scalars(select(Plan).where(Plan.is_active.is_(True)).order_by(Plan.sort_order)).all()
    entitlements = db.scalars(select(Entitlement).where(Entitlement.user_id == user_id)).all()
    transactions = db.scalars(
        select(PaymentTransaction).where(PaymentTransaction.user_id == user_id)
    ).all()
    events = db.scalars(select(PaymentEvent).where(PaymentEvent.user_id == user_id)).all()
    inv_filter = (
        or_(Invoice.user_id == user_id, Invoice.coach_id == coach_id)
        if coach_id
        else (Invoice.user_id == user_id)
    )
    invoices = db.scalars(select(Invoice).where(inv_filter)).all()
    payout_filter = (
        or_(Payout.coach_user_id == user_id, Payout.coach_id == coach_id)
        if coach_id
        else (Payout.coach_user_id == user_id)
    )
    payouts = db.scalars(select(Payout).where(payout_filter)).all()
    ledger_entries = db.scalars(select(LedgerEntry).where(LedgerEntry.user_id == user_id)).all()

    return {
        "plans": [
            {
                "id": p.id, "code": p.code, "name": p.name, "billing_period": p.billing_period,
                "price_paise": p.price_paise, "currency": p.currency, "entitlements_json": p.entitlements_json,
            }
            for p in plans
        ],
        "entitlements": [
            {
                "id": e.id, "feature_key": e.feature_key, "value_json": e.value_json,
                "source": e.source, "plan_code": e.plan_code, "is_active": e.is_active,
                "expires_at": format_utc_iso(e.expires_at),
            }
            for e in entitlements
        ],
        "payment_transactions": [
            {
                "id": pt.id, "provider": pt.provider, "provider_payment_id": pt.provider_payment_id,
                "order_id": pt.order_id, "plan_code": pt.plan_code, "amount_inr": pt.amount_inr,
                "currency": pt.currency, "gross_amount_paise": pt.gross_amount_paise,
                "tax_amount_paise": pt.tax_amount_paise, "net_amount_paise": pt.net_amount_paise,
                "status": pt.status, "created_at": format_utc_iso(pt.created_at),
            }
            for pt in transactions
        ],
        "payment_events": [
            {
                "id": pe.id, "provider": pe.provider, "external_event_id": pe.external_event_id,
                "event_type": pe.event_type, "amount_paise": pe.amount_paise, "currency": pe.currency,
                "status": pe.status, "processed_at": format_utc_iso(pe.processed_at),
            }
            for pe in events
        ],
        "invoices": [
            {
                "id": inv.id, "invoice_number": inv.invoice_number, "invoice_kind": inv.invoice_kind,
                "currency": inv.currency, "subtotal_paise": inv.subtotal_paise,
                "tax_paise": inv.tax_paise, "total_paise": inv.total_paise,
                "status": inv.status, "issued_at": format_utc_iso(inv.issued_at),
            }
            for inv in invoices
        ],
        "payouts": [
            {
                "id": po.id, "currency": po.currency, "gross_amount_paise": po.gross_amount_paise,
                "platform_commission_paise": po.platform_commission_paise,
                "gst_on_commission_paise": po.gst_on_commission_paise,
                "gst_tcs_paise": po.gst_tcs_paise, "tds_194o_paise": po.tds_194o_paise,
                "net_payout_paise": po.net_payout_paise, "status": po.status,
                "eligible_at": format_utc_iso(po.eligible_at), "settled_at": format_utc_iso(po.settled_at),
            }
            for po in payouts
        ],
        "ledger_entries": [
            {
                "id": le.id, "journal_id": le.journal_id, "account_code": le.account_code,
                "direction": le.direction, "amount_paise": le.amount_paise, "currency": le.currency,
                "reference_type": le.reference_type, "created_at": format_utc_iso(le.created_at),
            }
            for le in ledger_entries
        ],
    }
