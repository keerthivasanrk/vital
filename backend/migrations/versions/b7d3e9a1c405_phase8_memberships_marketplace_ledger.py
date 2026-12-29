"""phase8_memberships_marketplace_ledger

Revision ID: b7d3e9a1c405
Revises: a8c4e7f2b904
Create Date: 2026-12-29 00:15:00.000000
"""

from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa
from alembic import op
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

revision: str = "b7d3e9a1c405"
down_revision: str | Sequence[str] | None = "a8c4e7f2b904"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _col(name: str, col_type: Any, *, nullable: bool = False) -> sa.Column[Any]:
    return sa.Column(name, col_type, nullable=nullable)


def _fk(tbl: str, col: str, ref: str, ondelete: str = "CASCADE") -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint(
        [col], [ref], name=op.f(f"fk_{tbl}_{col}_{ref.split('.')[0]}"), ondelete=ondelete
    )


def _tbl(
    name: str,
    cols: list[sa.Column[Any]],
    *,
    fks: tuple[sa.ForeignKeyConstraint, ...] = (),
    uqs: tuple[str | tuple[str, tuple[str, ...]], ...] = (),
    idx: tuple[str, ...] = (),
) -> None:
    constraints: list[Any] = [*fks, sa.PrimaryKeyConstraint("id", name=op.f(f"pk_{name}"))]
    for uq in uqs:
        if isinstance(uq, str):
            constraints.append(sa.UniqueConstraint(uq, name=op.f(f"uq_{name}_{uq}")))
        else:
            constraints.append(sa.UniqueConstraint(*uq[1], name=uq[0]))
    op.create_table(name, _col("id", sa.String(36)), *cols, *constraints)
    for col_name in idx:
        op.create_index(op.f(f"ix_{name}_{col_name}"), name, [col_name], unique=False)


def _alter_phase8_existing_tables(jv: sa.types.TypeEngine[Any]) -> None:
    dt, s = sa.DateTime(timezone=True), sa.String
    with op.batch_alter_table("subscriptions") as b_op:
        for c in (
            sa.Column("provider_subscription_id", s(128), nullable=True),
            sa.Column("provider_customer_id", s(128), nullable=True),
            sa.Column("billing_period", s(24), nullable=False, server_default=sa.text("'monthly'")),
            sa.Column("cancel_at_period_end", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("trial_end", dt, nullable=True),
            sa.Column("grace_period_end", dt, nullable=True),
            sa.Column("started_at", dt, nullable=True),
        ):
            b_op.add_column(c)
        b_op.create_index(op.f("ix_subscriptions_provider_subscription_id"), ["provider_subscription_id"], unique=False)

    with op.batch_alter_table("payment_transactions") as b_op:
        for c in (
            sa.Column("order_id", s(128), nullable=True),
            sa.Column("currency", s(8), nullable=False, server_default=sa.text("'INR'")),
            sa.Column("gross_amount_paise", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("tax_amount_paise", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("net_amount_paise", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("reference_type", s(32), nullable=True),
            sa.Column("reference_id", s(36), nullable=True),
            sa.Column("meta_json", jv, nullable=False, server_default=sa.text("'{}'")),
        ):
            b_op.add_column(c)
        b_op.create_index(op.f("ix_payment_transactions_order_id"), ["order_id"], unique=False)
        b_op.create_index(op.f("ix_payment_transactions_reference_id"), ["reference_id"], unique=False)


def _create_billing_tables(jv: Any, dt: Any, b: Any, i: Any, s: Any) -> None:
    _tbl("plans", [
        _col("code", s(32)), _col("name", s(80)), _col("description", s(255)),
        _col("billing_period", s(24)), _col("price_paise", i()), _col("currency", s(8)),
        _col("provider_product_id", s(128), nullable=True), _col("entitlements_json", jv),
        _col("is_active", b()), _col("sort_order", i()), _col("created_at", dt), _col("updated_at", dt),
    ], uqs=("code",))
    _tbl("entitlements", [
        _col("user_id", s(36)), _col("feature_key", s(64)), _col("value_json", jv),
        _col("source", s(32)), _col("plan_code", s(32), nullable=True), _col("is_active", b()),
        _col("expires_at", dt, nullable=True), _col("created_at", dt), _col("updated_at", dt),
    ], fks=(_fk("entitlements", "user_id", "users.id"),),
        uqs=(("uq_entitlement_user_feature", ("user_id", "feature_key")),), idx=("user_id", "feature_key"))
    _tbl("payment_events", [
        _col("user_id", s(36), nullable=True), _col("provider", s(32)), _col("external_event_id", s(128)),
        _col("event_type", s(64)), _col("reference_type", s(32), nullable=True),
        _col("reference_id", s(36), nullable=True), _col("amount_paise", i()), _col("currency", s(8)),
        _col("status", s(24)), _col("payload_json", jv), _col("processed_at", dt),
    ], fks=(_fk("payment_events", "user_id", "users.id", "SET NULL"),),
        uqs=("external_event_id",), idx=("user_id", "reference_id"))


def _create_marketplace_tables(jv: Any, dt: Any, b: Any, i: Any, s: Any) -> None:
    _tbl("coach_profiles", [
        _col("user_id", s(36)), _col("slug", s(64)), _col("display_name", s(120)),
        _col("legal_name", s(160)), _col("headline", s(180)), _col("bio", sa.Text()),
        _col("specialties", jv), _col("languages", jv), _col("country", s(8)),
        _col("city", s(80), nullable=True), _col("verification_status", s(24)),
        _col("is_accepting_clients", b()), _col("disclosure_json", jv), _col("gstin", s(20), nullable=True),
        _col("pan_verified", b()), _col("pan_last4", s(4), nullable=True), _col("avg_rating", sa.Float()),
        _col("review_count", i()), _col("created_at", dt), _col("updated_at", dt),
    ], fks=(_fk("coach_profiles", "user_id", "users.id"),), uqs=("user_id", "slug"))
    _tbl("coach_credentials", [
        _col("coach_id", s(36)), _col("user_id", s(36)), _col("credential_type", s(48)),
        _col("title", s(160)), _col("issuer", s(160)), _col("credential_number", s(80), nullable=True),
        _col("issued_year", i(), nullable=True), _col("expires_at", dt, nullable=True),
        _col("document_storage_key", s(255), nullable=True), _col("verification_status", s(24)),
        _col("reviewed_by_user_id", s(36), nullable=True), _col("review_note", s(320), nullable=True),
        _col("reviewed_at", dt, nullable=True), _col("created_at", dt),
    ], fks=(_fk("coach_credentials", "coach_id", "coach_profiles.id"),
            _fk("coach_credentials", "user_id", "users.id"),
            _fk("coach_credentials", "reviewed_by_user_id", "users.id", "SET NULL")), idx=("coach_id", "user_id"))
    _tbl("offers", [
        _col("coach_id", s(36)), _col("title", s(160)), _col("category", s(32)),
        _col("summary", sa.Text()), _col("deliverables_json", jv), _col("refund_policy_summary", s(320)),
        _col("duration_weeks", i()), _col("max_active_clients", i()), _col("is_active", b()),
        _col("moderation_status", s(24)), _col("created_at", dt), _col("updated_at", dt),
    ], fks=(_fk("offers", "coach_id", "coach_profiles.id"),), idx=("coach_id",))
    _tbl("offer_prices", [
        _col("offer_id", s(36)), _col("billing_period", s(24)), _col("currency", s(8)),
        _col("amount_paise", i()), _col("tax_inclusive", b()), _col("is_active", b()), _col("created_at", dt),
    ], fks=(_fk("offer_prices", "offer_id", "offers.id"),), idx=("offer_id",))
    _tbl("enrollments", [
        _col("client_user_id", s(36), nullable=True), _col("coach_id", s(36), nullable=True),
        _col("offer_id", s(36), nullable=True), _col("offer_price_id", s(36), nullable=True),
        _col("status", s(24)), _col("payment_provider", s(32)), _col("payment_transaction_id", s(36), nullable=True),
        _col("gross_amount_paise", i()), _col("currency", s(8)), _col("intake_answers_json", jv),
        _col("idempotency_key", s(128), nullable=True), _col("starts_at", dt, nullable=True),
        _col("ends_at", dt, nullable=True), _col("cancelled_at", dt, nullable=True),
        _col("created_at", dt), _col("updated_at", dt),
    ], fks=(_fk("enrollments", "client_user_id", "users.id", "SET NULL"),
            _fk("enrollments", "coach_id", "coach_profiles.id", "SET NULL"),
            _fk("enrollments", "offer_id", "offers.id", "SET NULL"),
            _fk("enrollments", "offer_price_id", "offer_prices.id", "SET NULL"),
            _fk("enrollments", "payment_transaction_id", "payment_transactions.id", "SET NULL")),
        uqs=("idempotency_key",), idx=("client_user_id", "coach_id", "offer_id"))
    _tbl("consent_grants", [
        _col("client_user_id", s(36)), _col("coach_id", s(36)), _col("enrollment_id", s(36), nullable=True),
        _col("allowed_scopes_json", jv), _col("include_body_metrics", b()), _col("status", s(24)),
        _col("granted_at", dt), _col("expires_at", dt, nullable=True), _col("revoked_at", dt, nullable=True),
        _col("updated_at", dt),
    ], fks=(_fk("consent_grants", "client_user_id", "users.id"), _fk("consent_grants", "coach_id", "coach_profiles.id"),
            _fk("consent_grants", "enrollment_id", "enrollments.id")), idx=("client_user_id", "coach_id", "enrollment_id"))
    _tbl("coach_messages_meta", [
        _col("enrollment_id", s(36)), _col("sender_user_id", s(36)), _col("recipient_user_id", s(36)),
        _col("inbox_message_id", s(36), nullable=True), _col("message_kind", s(32)), _col("ai_drafted", b()),
        _col("ai_attribution_label", s(120), nullable=True), _col("coach_edited", b()),
        _col("safety_filtered", b()), _col("metadata_json", jv), _col("created_at", dt),
    ], fks=(_fk("coach_messages_meta", "enrollment_id", "enrollments.id"), _fk("coach_messages_meta", "sender_user_id", "users.id"),
            _fk("coach_messages_meta", "recipient_user_id", "users.id"), _fk("coach_messages_meta", "inbox_message_id", "inbox_messages.id", "SET NULL")),
        idx=("enrollment_id", "sender_user_id", "recipient_user_id", "inbox_message_id"))
    _tbl("reviews", [
        _col("coach_id", s(36)), _col("enrollment_id", s(36)), _col("author_user_id", s(36)),
        _col("rating", i()), _col("comment", sa.Text()), _col("is_verified_client", b()),
        _col("moderation_status", s(24)), _col("created_at", dt), _col("updated_at", dt),
    ], fks=(_fk("reviews", "coach_id", "coach_profiles.id"), _fk("reviews", "enrollment_id", "enrollments.id"),
            _fk("reviews", "author_user_id", "users.id")),
        uqs=(("uq_review_enrollment_author", ("enrollment_id", "author_user_id")),), idx=("coach_id", "enrollment_id", "author_user_id"))


def _create_ledger_tables(jv: Any, dt: Any, i: Any, s: Any) -> None:
    _tbl("payouts", [
        _col("coach_id", s(36), nullable=True), _col("coach_user_id", s(36), nullable=True),
        _col("coach_label", s(120)), _col("currency", s(8)), _col("gross_amount_paise", i()),
        _col("platform_commission_paise", i()), _col("gst_on_commission_paise", i()),
        _col("gst_tcs_paise", i()), _col("tds_194o_paise", i()), _col("net_payout_paise", i()),
        _col("status", s(24)), _col("provider", s(32)), _col("provider_payout_id", s(128), nullable=True),
        _col("tax_breakdown_json", jv), _col("eligible_at", dt), _col("settled_at", dt, nullable=True), _col("created_at", dt),
    ], fks=(_fk("payouts", "coach_id", "coach_profiles.id", "SET NULL"), _fk("payouts", "coach_user_id", "users.id", "SET NULL")),
        uqs=("provider_payout_id",), idx=("coach_id", "coach_user_id"))
    _tbl("ledger_entries", [
        _col("journal_id", s(36)), _col("account_code", s(64)), _col("direction", s(12)),
        _col("amount_paise", i()), _col("currency", s(8)), _col("user_id", s(36), nullable=True),
        _col("coach_id", s(36), nullable=True), _col("enrollment_id", s(36), nullable=True),
        _col("payout_id", s(36), nullable=True), _col("reference_type", s(32)), _col("reference_id", s(36)),
        _col("description", s(200)), _col("idempotency_key", s(128)), _col("created_at", dt),
    ], fks=(_fk("ledger_entries", "user_id", "users.id", "SET NULL"), _fk("ledger_entries", "coach_id", "coach_profiles.id", "SET NULL"),
            _fk("ledger_entries", "enrollment_id", "enrollments.id", "SET NULL"), _fk("ledger_entries", "payout_id", "payouts.id", "SET NULL")),
        uqs=("idempotency_key",), idx=("journal_id", "account_code", "user_id", "coach_id", "enrollment_id", "payout_id", "reference_id"))
    _tbl("invoices", [
        _col("invoice_number", s(64)), _col("invoice_kind", s(32)), _col("user_id", s(36), nullable=True),
        _col("coach_id", s(36), nullable=True), _col("enrollment_id", s(36), nullable=True),
        _col("payment_transaction_id", s(36), nullable=True), _col("recipient_name", s(160)),
        _col("recipient_tax_id", s(32), nullable=True), _col("currency", s(8)),
        _col("subtotal_paise", i()), _col("tax_paise", i()), _col("total_paise", i()),
        _col("tax_details_json", jv), _col("status", s(24)), _col("issued_at", dt),
    ], fks=(_fk("invoices", "user_id", "users.id", "SET NULL"), _fk("invoices", "coach_id", "coach_profiles.id", "SET NULL"),
            _fk("invoices", "enrollment_id", "enrollments.id", "SET NULL"), _fk("invoices", "payment_transaction_id", "payment_transactions.id", "SET NULL")),
        uqs=("invoice_number",), idx=("user_id", "coach_id", "enrollment_id"))


def upgrade() -> None:
    """Apply Phase 8 Memberships, Ethical Coach Marketplace, Ledger, and Tax tables."""
    jv = sa.JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")
    dt = sa.DateTime(timezone=True)
    _alter_phase8_existing_tables(jv)
    _create_billing_tables(jv, dt, sa.Boolean, sa.Integer, sa.String)
    _create_marketplace_tables(jv, dt, sa.Boolean, sa.Integer, sa.String)
    _create_ledger_tables(jv, dt, sa.Integer, sa.String)


def downgrade() -> None:
    """Revert Phase 8 Memberships, Ethical Coach Marketplace, and Ledger schema additions."""
    drop_specs = (
        ("invoices", ("ix_invoices_enrollment_id", "ix_invoices_coach_id", "ix_invoices_user_id")),
        ("ledger_entries", ("ix_ledger_entries_reference_id", "ix_ledger_entries_payout_id", "ix_ledger_entries_enrollment_id", "ix_ledger_entries_coach_id", "ix_ledger_entries_user_id", "ix_ledger_entries_account_code", "ix_ledger_entries_journal_id")),
        ("payouts", ("ix_payouts_coach_user_id", "ix_payouts_coach_id")),
        ("reviews", ("ix_reviews_author_user_id", "ix_reviews_enrollment_id", "ix_reviews_coach_id")),
        ("coach_messages_meta", ("ix_coach_messages_meta_inbox_message_id", "ix_coach_messages_meta_recipient_user_id", "ix_coach_messages_meta_sender_user_id", "ix_coach_messages_meta_enrollment_id")),
        ("consent_grants", ("ix_consent_grants_enrollment_id", "ix_consent_grants_coach_id", "ix_consent_grants_client_user_id")),
        ("enrollments", ("ix_enrollments_offer_id", "ix_enrollments_coach_id", "ix_enrollments_client_user_id")),
        ("offer_prices", ("ix_offer_prices_offer_id",)), ("offers", ("ix_offers_coach_id",)),
        ("coach_credentials", ("ix_coach_credentials_user_id", "ix_coach_credentials_coach_id")), ("coach_profiles", ()),
        ("payment_events", ("ix_payment_events_reference_id", "ix_payment_events_user_id")),
        ("entitlements", ("ix_entitlements_feature_key", "ix_entitlements_user_id")), ("plans", ()),
    )
    for tbl, indexes in drop_specs:
        for idx in indexes:
            op.drop_index(op.f(idx), table_name=tbl)
        op.drop_table(tbl)
    with op.batch_alter_table("payment_transactions") as b_op:
        for idx in ("ix_payment_transactions_reference_id", "ix_payment_transactions_order_id"):
            b_op.drop_index(op.f(idx))
        for col in ("meta_json", "reference_id", "reference_type", "net_amount_paise", "tax_amount_paise", "gross_amount_paise", "currency", "order_id"):
            b_op.drop_column(col)
    with op.batch_alter_table("subscriptions") as b_op:
        b_op.drop_index(op.f("ix_subscriptions_provider_subscription_id"))
        for col in ("started_at", "grace_period_end", "trial_end", "cancel_at_period_end", "billing_period", "provider_customer_id", "provider_subscription_id"):
            b_op.drop_column(col)
