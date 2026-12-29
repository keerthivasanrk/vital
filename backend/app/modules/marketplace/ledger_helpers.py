"""Shared helpers for double-entry ledger lines, FY tax aggregation, and payment tx linkage."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Literal
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.core.errors import VitalAppError
from app.modules.marketplace.enrollment_helpers import compute_enrollment_pricing
from app.modules.marketplace.models import Enrollment, OfferPrice
from app.modules.marketplace.models_ledger import Payout


@dataclass(frozen=True, slots=True)
class LedgerLine:
    """Single immutable double-entry ledger line item in integer paise."""

    account_code: str
    direction: Literal["debit", "credit"]
    amount_paise: int
    description: str = ""
    idempotency_key: str | None = None


def ledger_err(status: int, code: str, title: str, detail: str) -> VitalAppError:
    """Build a typed RFC 7807 VitalAppError for ledger operations."""
    return VitalAppError(status_code=status, error_code=code, title=title, detail=detail)


def normalize_ledger_line(
    item: LedgerLine | Mapping[str, Any], journal_id: str, idx: int
) -> LedgerLine:
    """Normalize a LedgerLine or mapping into a validated LedgerLine instance."""
    if isinstance(item, LedgerLine):
        return item
    raw_dir = str(item.get("direction") or "").strip().lower()
    if raw_dir not in {"debit", "credit"}:
        raise ledger_err(
            422,
            "invalid_ledger_direction",
            "Invalid Ledger Direction",
            f"Direction must be 'debit' or 'credit', got {raw_dir!r}.",
        )
    direction: Literal["debit", "credit"] = "debit" if raw_dir == "debit" else "credit"
    raw_amt = item.get("amount_paise", 0)
    if isinstance(raw_amt, bool) or not isinstance(raw_amt, int):
        raise ledger_err(
            422,
            "invalid_ledger_amount",
            "Invalid Ledger Amount",
            "Ledger amount_paise must be an integer.",
        )
    raw_key = item.get("idempotency_key")
    return LedgerLine(
        account_code=str(item.get("account_code") or "").strip(),
        direction=direction,
        amount_paise=raw_amt,
        description=str(item.get("description") or ""),
        idempotency_key=str(raw_key) if raw_key else f"{journal_id}:{idx}",
    )


def find_mapper_class(table_name: str) -> Any | None:
    """Resolve an ORM model class by table name without cross-module imports."""
    for mapper in Base.registry.mappers:
        if mapper.local_table.name == table_name:
            return mapper.class_
    return None


def ensure_enrollment_payment_tx(
    db: Session, *, enrollment: Enrollment, pricing: dict[str, Any]
) -> str | None:
    """Create or link a captured PaymentTransaction row for an enrollment without importing platform."""
    if enrollment.payment_transaction_id:
        return enrollment.payment_transaction_id
    pt_model = find_mapper_class("payment_transactions")
    if pt_model is None:
        return None
    pay_id = f"pay_enr_{enrollment.id}"
    existing = db.scalar(select(pt_model).where(pt_model.provider_payment_id == pay_id))
    if existing is not None:
        enrollment.payment_transaction_id = existing.id
        return str(existing.id)
    total_p = int(pricing["total_paise"])
    pt = pt_model(
        user_id=enrollment.client_user_id or "deleted_user",
        provider=enrollment.payment_provider,
        provider_payment_id=pay_id,
        order_id=f"enr_ord_{enrollment.id.replace('-', '')[:16]}",
        plan_code="coach_offer",
        amount_inr=total_p // 100,
        currency=enrollment.currency,
        gross_amount_paise=total_p,
        tax_amount_paise=int(pricing["gst_paise"]),
        net_amount_paise=int(pricing["subtotal_paise"]),
        reference_type="enrollment",
        reference_id=enrollment.id,
        status="captured",
        meta_json={
            "coach_id": enrollment.coach_id,
            "offer_id": enrollment.offer_id,
            "is_sandbox": enrollment.payment_provider == "sandbox",
        },
    )
    db.add(pt)
    db.flush()
    enrollment.payment_transaction_id = pt.id
    return str(pt.id)


def coach_fy_gross_paise(db: Session, coach_id: str, now_utc: datetime) -> int:
    """Sum non-voided coach gross payouts within the current Indian Financial Year (Apr-Mar)."""
    ist_now = now_utc.astimezone(ZoneInfo("Asia/Kolkata"))
    fy_year = ist_now.year if ist_now.month >= 4 else ist_now.year - 1
    fy_start = datetime(fy_year, 4, 1, tzinfo=ZoneInfo("Asia/Kolkata")).astimezone(UTC)
    total = db.scalar(
        select(func.coalesce(func.sum(Payout.gross_amount_paise), 0)).where(
            Payout.coach_id == coach_id,
            Payout.status.notin_(("voided", "refunded")),
            Payout.created_at >= fy_start,
        )
    )
    return int(total or 0)


def derive_enrollment_pricing(
    enrollment: Enrollment, offer_price: OfferPrice | None, pricing: dict[str, Any] | None
) -> dict[str, Any]:
    """Resolve GST-inclusive/exclusive integer-paise pricing breakdown for an enrollment."""
    if pricing is not None:
        return pricing
    if offer_price is not None:
        return compute_enrollment_pricing(offer_price)
    total = int(enrollment.gross_amount_paise)
    subtotal = round(total * 10_000 / 11_800)
    return {
        "currency": enrollment.currency,
        "gst_rate_bps": 1800,
        "tax_inclusive": True,
        "subtotal_paise": subtotal,
        "gst_paise": total - subtotal,
        "total_paise": total,
    }
