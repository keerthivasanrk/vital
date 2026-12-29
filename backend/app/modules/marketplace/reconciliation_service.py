"""Ledger settlement reconciliation and formula-injection-safe CSV exports."""

from __future__ import annotations

import csv
import io
from typing import Any, Final

from sqlalchemy import asc, func, select
from sqlalchemy.orm import Session

from app.core.database import Base, format_utc_iso, utcnow
from app.modules.marketplace.models import Enrollment
from app.modules.marketplace.models_ledger import LedgerEntry, Payout

_FORMULA_PREFIXES: Final[tuple[str, ...]] = ("=", "+", "-", "@", "\t", "\r")


def sanitize_csv_cell(value: Any) -> str:
    """Neutralize spreadsheet formula-injection prefixes (=, +, -, @, tab, CR)."""
    if value is None:
        return ""
    text = str(value)
    stripped = text.lstrip(" ")
    if text.startswith(_FORMULA_PREFIXES) or stripped.startswith(_FORMULA_PREFIXES):
        return f"'{text}"
    return text


def _find_mapper_class(table_name: str) -> Any | None:
    for mapper in Base.registry.mappers:
        if mapper.local_table.name == table_name:
            return mapper.class_
    return None


def _ledger_direction_sum(db: Session, direction: str, account_code: str | None = None) -> int:
    stmt = select(func.coalesce(func.sum(LedgerEntry.amount_paise), 0)).where(LedgerEntry.direction == direction)
    if account_code is not None:
        stmt = stmt.where(LedgerEntry.account_code == account_code)
    return int(db.scalar(stmt) or 0)


def run_ledger_reconciliation(db: Session) -> dict[str, Any]:
    """Reconcile global ledger balance, cash:clearing vs active Enrollments and PaymentTransactions."""
    global_debits = _ledger_direction_sum(db, "debit")
    global_credits = _ledger_direction_sum(db, "credit")
    ledger_imbalance = global_debits - global_credits
    cash_clearing_net = _ledger_direction_sum(db, "debit", "cash:clearing") - _ledger_direction_sum(db, "credit", "cash:clearing")
    coach_payable_net = _ledger_direction_sum(db, "credit", "liability:coach_payable") - _ledger_direction_sum(db, "debit", "liability:coach_payable")

    active_enr_gross = int(db.scalar(select(func.coalesce(func.sum(Enrollment.gross_amount_paise), 0)).where(Enrollment.status.in_(("active", "completed")))) or 0)
    active_enr_count = int(db.scalar(select(func.count(Enrollment.id)).where(Enrollment.status.in_(("active", "completed")))) or 0)
    refunded_enr_count = int(db.scalar(select(func.count(Enrollment.id)).where(Enrollment.status == "refunded")) or 0)

    pt_model = _find_mapper_class("payment_transactions")
    pt_captured_paise, pt_captured_count = 0, 0
    if pt_model is not None:
        pt_captured_paise = int(db.scalar(select(func.coalesce(func.sum(pt_model.gross_amount_paise), 0)).where(pt_model.reference_type == "enrollment", pt_model.status == "captured")) or 0)
        pt_captured_count = int(db.scalar(select(func.count(pt_model.id)).where(pt_model.reference_type == "enrollment", pt_model.status == "captured")) or 0)

    pending_payouts_net = int(db.scalar(select(func.coalesce(func.sum(Payout.net_payout_paise), 0)).where(Payout.status.in_(("pending", "held")))) or 0)
    settled_payouts_net = int(db.scalar(select(func.coalesce(func.sum(Payout.net_payout_paise), 0)).where(Payout.status == "settled")) or 0)

    enr_discrepancy = active_enr_gross - cash_clearing_net
    pt_discrepancy = pt_captured_paise - cash_clearing_net
    payout_discrepancy = pending_payouts_net - coach_payable_net
    max_discrepancy = max(abs(ledger_imbalance), abs(enr_discrepancy), abs(pt_discrepancy), abs(payout_discrepancy))

    return {
        "is_reconciled": max_discrepancy == 0,
        "discrepancy_paise": max_discrepancy,
        "global_debits_paise": global_debits,
        "global_credits_paise": global_credits,
        "ledger_imbalance_paise": ledger_imbalance,
        "cash_clearing_net_paise": cash_clearing_net,
        "active_enrollments_count": active_enr_count,
        "refunded_enrollments_count": refunded_enr_count,
        "active_enrollments_gross_paise": active_enr_gross,
        "payment_transactions_count": pt_captured_count,
        "payment_transactions_captured_paise": pt_captured_paise,
        "enrollment_vs_ledger_discrepancy_paise": enr_discrepancy,
        "payment_tx_vs_ledger_discrepancy_paise": pt_discrepancy,
        "coach_payable_net_paise": coach_payable_net,
        "pending_payouts_net_paise": pending_payouts_net,
        "settled_payouts_net_paise": settled_payouts_net,
        "payout_liability_discrepancy_paise": payout_discrepancy,
        "checked_at": format_utc_iso(utcnow()),
    }


def export_ledger_csv(db: Session) -> str:
    """Export LedgerEntry rows as CSV with spreadsheet formula-injection neutralization."""
    rows = db.scalars(select(LedgerEntry).order_by(asc(LedgerEntry.created_at), asc(LedgerEntry.id))).all()
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(["id", "journal_id", "account_code", "direction", "amount_paise", "currency", "user_id", "coach_id", "enrollment_id", "payout_id", "reference_type", "reference_id", "description", "idempotency_key", "created_at"])
    for e in rows:
        writer.writerow([
            sanitize_csv_cell(e.id), sanitize_csv_cell(e.journal_id), sanitize_csv_cell(e.account_code),
            sanitize_csv_cell(e.direction), e.amount_paise, sanitize_csv_cell(e.currency),
            sanitize_csv_cell(e.user_id), sanitize_csv_cell(e.coach_id), sanitize_csv_cell(e.enrollment_id),
            sanitize_csv_cell(e.payout_id), sanitize_csv_cell(e.reference_type), sanitize_csv_cell(e.reference_id),
            sanitize_csv_cell(e.description), sanitize_csv_cell(e.idempotency_key), sanitize_csv_cell(format_utc_iso(e.created_at)),
        ])
    return buf.getvalue()


def export_payouts_csv(db: Session) -> str:
    """Export Payout rows as CSV with spreadsheet formula-injection neutralization."""
    rows = db.scalars(select(Payout).order_by(asc(Payout.created_at), asc(Payout.id))).all()
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(["id", "coach_id", "coach_label", "currency", "gross_amount_paise", "platform_commission_paise", "gst_on_commission_paise", "gst_tcs_paise", "tds_194o_paise", "net_payout_paise", "status", "provider", "provider_payout_id", "eligible_at", "settled_at", "created_at"])
    for p in rows:
        writer.writerow([
            sanitize_csv_cell(p.id), sanitize_csv_cell(p.coach_id), sanitize_csv_cell(p.coach_label),
            sanitize_csv_cell(p.currency), p.gross_amount_paise, p.platform_commission_paise,
            p.gst_on_commission_paise, p.gst_tcs_paise, p.tds_194o_paise, p.net_payout_paise,
            sanitize_csv_cell(p.status), sanitize_csv_cell(p.provider), sanitize_csv_cell(p.provider_payout_id),
            sanitize_csv_cell(format_utc_iso(p.eligible_at)), sanitize_csv_cell(format_utc_iso(p.settled_at)),
            sanitize_csv_cell(format_utc_iso(p.created_at)),
        ])
    return buf.getvalue()
