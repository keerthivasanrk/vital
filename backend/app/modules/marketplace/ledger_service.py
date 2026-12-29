"""Double-entry integer-paise LedgerEntry, GST Invoice, T+7 Payout, and refund service."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import format_utc_iso, new_uuid, utcnow
from app.core.outbox import emit_event, record_audit
from app.modules.identity.models import UserProfile
from app.modules.marketplace.enrollment_helpers import register_enrollment_financials_hook
from app.modules.marketplace.ledger_helpers import (
    LedgerLine,
    coach_fy_gross_paise,
    derive_enrollment_pricing,
    ensure_enrollment_payment_tx,
    find_mapper_class,
    ledger_err,
    normalize_ledger_line,
)
from app.modules.marketplace.models import CoachProfile, ConsentGrant, Enrollment, Offer, OfferPrice
from app.modules.marketplace.models_ledger import Invoice, LedgerEntry, Payout
from app.modules.marketplace.tax_calculator import compute_commission_and_taxes

__all__ = [
    "LedgerLine",
    "record_enrollment_refund",
    "record_enrollment_settlement",
    "record_journal_entries",
]


def record_journal_entries(
    db: Session,
    *,
    journal_id: str,
    lines: Sequence[LedgerLine | Mapping[str, Any]],
    currency: str = "INR",
    user_id: str | None = None,
    coach_id: str | None = None,
    enrollment_id: str | None = None,
    payout_id: str | None = None,
    reference_type: str = "manual",
    reference_id: str = "",
    commit: bool = True,
) -> list[LedgerEntry]:
    """Validate positive integer-paise amounts and sum(debits)==sum(credits), then persist LedgerEntry rows."""
    if not lines:
        raise ledger_err(422, "ledger_empty_journal", "Empty Ledger Journal", "Journal must contain at least two balanced entries.")

    normalized = [normalize_ledger_line(line, journal_id, idx) for idx, line in enumerate(lines)]
    debits, credits = 0, 0
    for line in normalized:
        if not line.account_code.strip():
            raise ledger_err(422, "invalid_account_code", "Invalid Account Code", "Ledger account_code cannot be empty.")
        if line.direction not in {"debit", "credit"}:
            raise ledger_err(422, "invalid_ledger_direction", "Invalid Ledger Direction", f"Unsupported direction: {line.direction!r}.")
        if isinstance(line.amount_paise, bool) or not isinstance(line.amount_paise, int) or line.amount_paise <= 0:
            raise ledger_err(422, "invalid_ledger_amount", "Invalid Ledger Amount", "Ledger entry amount_paise must be > 0.")
        debits += line.amount_paise if line.direction == "debit" else 0
        credits += line.amount_paise if line.direction == "credit" else 0

    if debits != credits or debits <= 0:
        raise ledger_err(422, "ledger_imbalance", "Ledger Imbalance", f"Journal {journal_id} imbalance: debits ({debits}) != credits ({credits}).")

    keys = [line.idempotency_key or f"{journal_id}:{idx}:{line.account_code}" for idx, line in enumerate(normalized)]
    existing = db.scalars(select(LedgerEntry).where(LedgerEntry.idempotency_key.in_(keys))).all()
    if existing:
        if len(existing) == len(keys):
            return list(existing)
        raise ledger_err(409, "ledger_idempotency_conflict", "Ledger Idempotency Conflict", "Partial journal idempotency key collision detected.")

    entries = [
        LedgerEntry(
            journal_id=journal_id, account_code=line.account_code.strip(), direction=line.direction,
            amount_paise=line.amount_paise, currency=currency.upper(), user_id=user_id, coach_id=coach_id,
            enrollment_id=enrollment_id, payout_id=payout_id, reference_type=reference_type,
            reference_id=reference_id or journal_id, description=line.description[:200], idempotency_key=key[:128],
        )
        for line, key in zip(normalized, keys, strict=True)
    ]
    db.add_all(entries)
    db.flush()
    if commit:
        db.commit()
    return entries


def record_enrollment_settlement(
    db: Session, *, enrollment: Enrollment, offer_price: OfferPrice | None = None,
    idempotency_key: str | None = None, pricing: dict[str, Any] | None = None, commit: bool = True,
) -> dict[str, Any]:
    """Atomically settle an enrollment into balanced LedgerEntries, GST Invoice (SAC 999293), and T+7 Payout."""
    capture_key = f"enrollment:{enrollment.id}:capture"
    existing_cap = db.scalar(select(LedgerEntry).where(LedgerEntry.idempotency_key == capture_key))
    if existing_cap is not None:
        inv = db.scalar(select(Invoice).where(Invoice.enrollment_id == enrollment.id))
        payout = db.get(Payout, existing_cap.payout_id) if existing_cap.payout_id else None
        return {
            "already_settled": True, "journal_id": existing_cap.journal_id,
            "invoice_id": inv.id if inv else None, "invoice_number": inv.invoice_number if inv else None,
            "payout_id": payout.id if payout else None, "eligible_at": format_utc_iso(payout.eligible_at) if payout else None,
            "tax_breakdown": dict(payout.tax_breakdown_json) if payout else {},
        }

    coach = db.get(CoachProfile, enrollment.coach_id) if enrollment.coach_id else None
    if coach is None:
        raise ledger_err(404, "coach_not_found", "Coach Not Found", "Coach profile missing for settlement.")

    cfg, now = get_settings(), utcnow()
    resolved_pricing = derive_enrollment_pricing(enrollment, offer_price, pricing)
    gross_paise = int(enrollment.gross_amount_paise or resolved_pricing["total_paise"])
    enrollment.gross_amount_paise = gross_paise
    breakdown = compute_commission_and_taxes(gross_paise=gross_paise, pan_verified=bool(coach.pan_verified), cumulative_coach_gross_paise=coach_fy_gross_paise(db, coach.id, now), settings=cfg)
    pt_id = ensure_enrollment_payment_tx(db, enrollment=enrollment, pricing={**resolved_pricing, "total_paise": gross_paise})

    eligible_at = now + timedelta(days=cfg.payout_settlement_days)
    payout = Payout(
        coach_id=coach.id, coach_user_id=coach.user_id, coach_label=coach.legal_name or coach.display_name,
        currency=enrollment.currency, gross_amount_paise=gross_paise, platform_commission_paise=breakdown.commission_paise,
        gst_on_commission_paise=breakdown.gst_on_commission_paise, gst_tcs_paise=breakdown.gst_tcs_paise,
        tds_194o_paise=breakdown.tds_194o_paise, net_payout_paise=breakdown.net_payout_paise,
        status="pending", provider=enrollment.payment_provider,
        tax_breakdown_json={**breakdown.to_dict(), "enrollment_id": enrollment.id, "idempotency_key": idempotency_key or capture_key},
        eligible_at=eligible_at,
        created_at=now,
    )
    db.add(payout)
    db.flush()

    journal_id = new_uuid()
    credit_specs = (("revenue:platform_commission", breakdown.commission_paise, "commission"), ("tax:gst_commission", breakdown.gst_on_commission_paise, "gst_commission"), ("tax:gst_tcs", breakdown.gst_tcs_paise, "gst_tcs"), ("tax:tds_194o", breakdown.tds_194o_paise, "tds_194o"), ("liability:coach_payable", breakdown.net_payout_paise, "coach_payable"))
    lines = [LedgerLine("cash:clearing", "debit", gross_paise, f"Enrollment {enrollment.id} capture", capture_key)]
    lines.extend(LedgerLine(acct, "credit", amt, f"Enrollment {enrollment.id} {sfx}", f"{capture_key}:{sfx}") for acct, amt, sfx in credit_specs if amt > 0)
    entries = record_journal_entries(db, journal_id=journal_id, lines=lines, currency=enrollment.currency, user_id=enrollment.client_user_id, coach_id=coach.id, enrollment_id=enrollment.id, payout_id=payout.id, reference_type="enrollment_settlement", reference_id=enrollment.id, commit=False)

    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == enrollment.client_user_id)) if enrollment.client_user_id else None
    seller_info = {"coach_id": coach.id, "legal_name": coach.legal_name or coach.display_name, "display_name": coach.display_name, "city": coach.city, "country": coach.country, "gstin": coach.gstin}
    invoice = Invoice(
        invoice_number=f"VTL-{now:%Y%m%d}-{enrollment.id.replace('-', '')[:10].upper()}", invoice_kind="coaching_enrollment",
        user_id=enrollment.client_user_id, coach_id=coach.id, enrollment_id=enrollment.id, payment_transaction_id=pt_id,
        recipient_name=prof.display_name if prof else "VITAL Member", recipient_tax_id=None, currency=enrollment.currency,
        subtotal_paise=int(resolved_pricing["subtotal_paise"]), tax_paise=int(resolved_pricing["gst_paise"]), total_paise=gross_paise,
        tax_details_json={"sac_code": "999293", "sac_description": "Other education and training services n.e.c.", "gst_rate_bps": int(resolved_pricing["gst_rate_bps"]), "seller": seller_info, "seller_legal_name": seller_info["legal_name"], "seller_city": coach.city, "seller_gstin": coach.gstin, "tax_breakdown": breakdown.to_dict()},
        status="issued", issued_at=now,
    )
    db.add(invoice)
    db.flush()
    if commit:
        db.commit()
    return {"already_settled": False, "journal_id": journal_id, "invoice_id": invoice.id, "invoice_number": invoice.invoice_number, "payout_id": payout.id, "eligible_at": format_utc_iso(eligible_at), "tax_breakdown": breakdown.to_dict(), "ledger_entry_count": len(entries)}


def record_enrollment_refund(
    db: Session, *, enrollment_id: str, reason: str, actor_user_id: str, idempotency_key: str | None = None, commit: bool = True,
) -> dict[str, Any]:
    """Reverse enrollment settlement entries cleanly, void pending payout, mark Invoice/Enrollment refunded, and audit."""
    refund_key = f"enrollment:{enrollment_id}:refund"
    existing_ref = db.scalar(select(LedgerEntry).where(LedgerEntry.idempotency_key == refund_key))
    enrollment = db.get(Enrollment, enrollment_id)
    if enrollment is None:
        raise ledger_err(404, "enrollment_not_found", "Enrollment Not Found", "Enrollment not found.")
    if existing_ref is not None:
        return {"already_refunded": True, "enrollment_id": enrollment.id, "status": enrollment.status, "refund_journal_id": existing_ref.journal_id}
    if enrollment.status not in {"active", "completed"}:
        raise ledger_err(409, "enrollment_not_refundable", "Enrollment Not Refundable", f"Cannot refund enrollment in status {enrollment.status!r}.")

    cap_entry = db.scalar(select(LedgerEntry).where(LedgerEntry.idempotency_key == f"enrollment:{enrollment.id}:capture"))
    if cap_entry is None:
        raise ledger_err(409, "settlement_not_found", "Settlement Not Found", "No settlement ledger journal found for this enrollment.")

    payout = db.get(Payout, cap_entry.payout_id) if cap_entry.payout_id else None
    if payout is not None and payout.status == "settled":
        raise ledger_err(409, "payout_already_settled", "Payout Already Settled", "Cannot void a payout already settled to bank.")
    if payout is not None:
        payout.status = "voided"
        payout.tax_breakdown_json = {**dict(payout.tax_breakdown_json or {}), "void_reason": reason}

    orig_entries = db.scalars(select(LedgerEntry).where(LedgerEntry.journal_id == cap_entry.journal_id)).all()
    refund_journal_id, now = new_uuid(), utcnow()
    rev_lines = [
        LedgerLine(orig.account_code, "credit" if orig.direction == "debit" else "debit", orig.amount_paise, f"Refund enrollment {enrollment.id}: {reason[:80]}", refund_key if orig.account_code == "cash:clearing" else f"{refund_key}:{orig.account_code}")
        for orig in orig_entries
    ]
    rev_entries = record_journal_entries(db, journal_id=refund_journal_id, lines=rev_lines, currency=enrollment.currency, user_id=enrollment.client_user_id, coach_id=enrollment.coach_id, enrollment_id=enrollment.id, payout_id=cap_entry.payout_id, reference_type="enrollment_refund", reference_id=enrollment.id, commit=False)

    enrollment.status, enrollment.cancelled_at = "refunded", now
    for inv in db.scalars(select(Invoice).where(Invoice.enrollment_id == enrollment.id)).all():
        inv.status = "refunded"
    for grant in db.scalars(select(ConsentGrant).where(ConsentGrant.enrollment_id == enrollment.id, ConsentGrant.status == "active")).all():
        grant.status, grant.revoked_at, grant.allowed_scopes_json, grant.include_body_metrics = "revoked", now, [], False
    pt_model = find_mapper_class("payment_transactions")
    if pt_model is not None and enrollment.payment_transaction_id:
        pt = db.get(pt_model, enrollment.payment_transaction_id)
        if pt is not None:
            pt.status = "refunded"

    record_audit(db, actor_user_id=actor_user_id, action="ENROLLMENT_REFUNDED", target_type="enrollment", target_id=enrollment.id, details={"reason": reason, "refund_journal_id": refund_journal_id, "amount_paise": enrollment.gross_amount_paise, "idempotency_key": idempotency_key or refund_key})
    emit_event(db, event_type="ENROLLMENT_REFUNDED", aggregate_type="enrollment", aggregate_id=enrollment.id, payload={"enrollment_id": enrollment.id, "refund_journal_id": refund_journal_id, "amount_paise": enrollment.gross_amount_paise})
    if commit:
        db.commit()
    return {"already_refunded": False, "enrollment_id": enrollment.id, "status": enrollment.status, "refund_journal_id": refund_journal_id, "reversed_entries_count": len(rev_entries), "payout_status": payout.status if payout else None}


def _enrollment_financials_hook(db: Session, enrollment: Enrollment, _coach: CoachProfile, _offer: Offer, pricing: dict[str, Any]) -> dict[str, Any]:
    offer_price = db.get(OfferPrice, enrollment.offer_price_id) if enrollment.offer_price_id else None
    return record_enrollment_settlement(db, enrollment=enrollment, offer_price=offer_price, idempotency_key=enrollment.idempotency_key or enrollment.id, pricing=pricing, commit=False)


register_enrollment_financials_hook(_enrollment_financials_hook)
