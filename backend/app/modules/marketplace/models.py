"""Phase 8 SQLAlchemy models for Ethical Coach Marketplace profiles, offers, enrollments, consents, and reviews."""

from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONVariant, new_uuid, utcnow


class CoachProfile(Base):
    """Verified Coach Marketplace storefront and E-Commerce Rules 2020 seller disclosure."""

    __tablename__ = "coach_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    legal_name: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    headline: Mapped[str] = mapped_column(String(180), nullable=False, default="")
    bio: Mapped[str] = mapped_column(Text, nullable=False, default="")
    specialties: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    languages: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    country: Mapped[str] = mapped_column(String(8), nullable=False, default="IN")
    city: Mapped[str | None] = mapped_column(String(80), nullable=True)
    verification_status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    is_accepting_clients: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    disclosure_json: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    gstin: Mapped[str | None] = mapped_column(String(20), nullable=True)
    pan_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    pan_last4: Mapped[str | None] = mapped_column(String(4), nullable=True)
    avg_rating: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    review_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class CoachCredential(Base):
    """Submitted coaching qualification and private-bucket verification evidence."""

    __tablename__ = "coach_credentials"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    coach_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("coach_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    credential_type: Mapped[str] = mapped_column(String(48), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    issuer: Mapped[str] = mapped_column(String(160), nullable=False)
    credential_number: Mapped[str | None] = mapped_column(String(80), nullable=True)
    issued_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    document_storage_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    verification_status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending")
    reviewed_by_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    review_note: Mapped[str | None] = mapped_column(String(320), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Offer(Base):
    """Structured coaching package with transparent deliverables and refund policy."""

    __tablename__ = "offers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    coach_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("coach_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    deliverables_json: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    refund_policy_summary: Mapped[str] = mapped_column(
        String(320), nullable=False, default="7-day transparent cancellation before first check-in"
    )
    duration_weeks: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    max_active_clients: Mapped[int] = mapped_column(Integer, nullable=False, default=20)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    moderation_status: Mapped[str] = mapped_column(String(24), nullable=False, default="approved")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class OfferPrice(Base):
    """Integer-paise pricing option attached to a marketplace Offer."""

    __tablename__ = "offer_prices"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    offer_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("offers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    billing_period: Mapped[str] = mapped_column(String(24), nullable=False, default="monthly")
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    amount_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    tax_inclusive: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Enrollment(Base):
    """Client enrollment linking offer checkout with personal intake answers scrubbed on erasure."""

    __tablename__ = "enrollments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    client_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    coach_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("coach_profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    offer_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("offers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    offer_price_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("offer_prices.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="pending_payment")
    payment_provider: Mapped[str] = mapped_column(String(32), nullable=False, default="sandbox")
    payment_transaction_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("payment_transactions.id", ondelete="SET NULL"), nullable=True
    )
    gross_amount_paise: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    intake_answers_json: Mapped[dict[str, Any]] = mapped_column(
        JSONVariant, nullable=False, default=dict
    )
    idempotency_key: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class ConsentGrant(Base):
    """Scoped, time-bounded Coach Pass consent grant with 1-tap client revocation."""

    __tablename__ = "consent_grants"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    client_user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    coach_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("coach_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    enrollment_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("enrollments.id", ondelete="CASCADE"), nullable=True, index=True
    )
    allowed_scopes_json: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    include_body_metrics: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="active")
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class CoachMessageMeta(Base):
    """AI attribution and safety-filter metadata for Coach Hub coaching messages."""

    __tablename__ = "coach_messages_meta"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    enrollment_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("enrollments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sender_user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    recipient_user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    inbox_message_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("inbox_messages.id", ondelete="SET NULL"), nullable=True, index=True
    )
    message_kind: Mapped[str] = mapped_column(String(32), nullable=False, default="check_in")
    ai_drafted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    ai_attribution_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    coach_edited: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    safety_filtered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Review(Base):
    """Verified-client marketplace rating bound uniquely to an Enrollment."""

    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("enrollment_id", "author_user_id", name="uq_review_enrollment_author"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    coach_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("coach_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    enrollment_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("enrollments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_verified_client: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    moderation_status: Mapped[str] = mapped_column(String(24), nullable=False, default="published")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
