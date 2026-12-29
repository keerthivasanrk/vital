"""Phase 8 SQLAlchemy models for double-entry marketplace LedgerEntries, Payouts, and Invoices."""

from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONVariant, new_uuid, utcnow


class Payout(Base):
    """Coach payout settlement record with India tax withholding retained anonymously on erasure."""

    __tablename__ = "payouts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    coach_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("coach_profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    coach_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    coach_label: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    gross_amount_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    platform_commission_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    gst_on_commission_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    gst_tcs_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tds_194o_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    net_payout_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    provider: Mapped[str] = mapped_column(String(32), nullable=False, default="sandbox")
    provider_payout_id: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    tax_breakdown_json: Mapped[dict[str, Any]] = mapped_column(
        JSONVariant, nullable=False, default=dict
    )
    eligible_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    settled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class LedgerEntry(Base):
    """Immutable double-entry accounting line in integer paise (retained on DPDP erasure)."""

    __tablename__ = "ledger_entries"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    journal_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    account_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    direction: Mapped[str] = mapped_column(String(12), nullable=False)
    amount_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    coach_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("coach_profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    enrollment_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("enrollments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    payout_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("payouts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    reference_type: Mapped[str] = mapped_column(String(32), nullable=False)
    reference_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    description: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class Invoice(Base):
    """Statutory commercial/tax invoice anonymized to deleted_user on DPDP erasure."""

    __tablename__ = "invoices"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    invoice_number: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    invoice_kind: Mapped[str] = mapped_column(String(32), nullable=False)
    user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    coach_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("coach_profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    enrollment_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("enrollments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    payment_transaction_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("payment_transactions.id", ondelete="SET NULL"), nullable=True
    )
    recipient_name: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    recipient_tax_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    subtotal_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    tax_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    tax_details_json: Mapped[dict[str, Any]] = mapped_column(
        JSONVariant, nullable=False, default=dict
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="issued")
    issued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
