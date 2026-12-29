"""Admin Commerce & Coach KYC service: coach review, offer moderation, ledger/invoice/payout queries."""

from __future__ import annotations

from enum import StrEnum
from typing import Any, Literal, assert_never

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import emit_event, record_audit
from app.modules.identity.models import User
from app.modules.marketplace.models import CoachCredential, CoachProfile, Offer
from app.modules.marketplace.models_ledger import Invoice, LedgerEntry, Payout
from app.modules.marketplace.payouts_service import serialize_invoice, serialize_payout
from app.modules.marketplace.serializers import serialize_coach_private, serialize_offer


class CoachReviewDecision(StrEnum):
    """Supported admin decisions for Coach KYC review."""

    VERIFIED, REJECTED, SUSPENDED = "verified", "rejected", "suspended"


class OfferModerationStatus(StrEnum):
    """Supported admin moderation statuses for marketplace offers."""

    APPROVED, FLAGGED, SUSPENDED = "approved", "flagged", "suspended"


def list_coaches_for_review(
    db: Session, *, verification_status: str | None = None, limit: int = 100
) -> dict[str, Any]:
    """List coach KYC profiles with masked PAN and private credential verification links."""
    stmt = select(CoachProfile).order_by(desc(CoachProfile.created_at))
    if verification_status:
        stmt = stmt.where(CoachProfile.verification_status == verification_status.strip().lower())
    coaches = db.scalars(stmt.limit(limit)).all()
    return {"items": [serialize_coach_private(db, coach) for coach in coaches]}


def review_coach_kyc(
    db: Session,
    *,
    admin_user: User,
    coach_id: str,
    decision: Literal["verified", "rejected", "suspended"],
    note: str = "",
    approve_credentials: bool = True,
    pan_verified: bool | None = None,
) -> dict[str, Any]:
    """Approve, reject, or suspend a CoachProfile, updating credentials, role, and AuditLog."""
    coach = db.get(CoachProfile, coach_id)
    if coach is None:
        raise VitalAppError(status_code=404, error_code="coach_not_found", title="Coach Not Found", detail="Coach profile not found.")
    try:
        parsed = CoachReviewDecision(decision.strip().lower())
    except ValueError as exc:
        raise VitalAppError(status_code=422, error_code="invalid_coach_decision", title="Invalid Review Decision", detail=f"Unsupported coach KYC decision: {decision!r}.") from exc

    now = utcnow()
    coach_user = db.get(User, coach.user_id)
    pending_creds = db.scalars(select(CoachCredential).where(CoachCredential.coach_id == coach.id, CoachCredential.verification_status == "pending")).all()

    match parsed:
        case CoachReviewDecision.VERIFIED:
            coach.verification_status = "verified"
            coach.pan_verified = bool(pan_verified) if pan_verified is not None else bool(coach.pan_last4)
            if approve_credentials:
                for cred in pending_creds:
                    cred.verification_status, cred.reviewed_by_user_id = "verified", admin_user.id
                    cred.review_note, cred.reviewed_at = note or "Verified during coach KYC review", now
            if coach_user is not None and coach_user.role not in {"admin", "moderator"}:
                coach_user.role = "verified_coach"
        case CoachReviewDecision.REJECTED:
            coach.verification_status, coach.pan_verified, coach.is_accepting_clients = "rejected", False, False
            for cred in pending_creds:
                cred.verification_status, cred.reviewed_by_user_id = "rejected", admin_user.id
                cred.review_note, cred.reviewed_at = note or "Rejected during coach KYC review", now
            if coach_user is not None and coach_user.role not in {"admin", "moderator"}:
                coach_user.role = "user"
        case CoachReviewDecision.SUSPENDED:
            coach.verification_status, coach.is_accepting_clients = "suspended", False
            if coach_user is not None and coach_user.role not in {"admin", "moderator"}:
                coach_user.role = "user"
        case unreachable:
            assert_never(unreachable)

    record_audit(db, actor_user_id=admin_user.id, action="COACH_KYC_REVIEWED", target_type="coach_profile", target_id=coach.id, details={"decision": parsed.value, "approve_credentials": approve_credentials, "pan_verified": coach.pan_verified, "note": note})
    emit_event(db, event_type="COACH_KYC_REVIEWED", aggregate_type="coach_profile", aggregate_id=coach.id, payload={"coach_id": coach.id, "verification_status": coach.verification_status})
    db.commit()
    db.refresh(coach)
    return serialize_coach_private(db, coach)


def list_offers_for_moderation(
    db: Session, *, moderation_status: str | None = None, limit: int = 100
) -> dict[str, Any]:
    """List marketplace offers with coach summaries and moderation states."""
    stmt = select(Offer, CoachProfile).join(CoachProfile, CoachProfile.id == Offer.coach_id).order_by(desc(Offer.created_at))
    if moderation_status:
        stmt = stmt.where(Offer.moderation_status == moderation_status.strip().lower())
    rows = db.execute(stmt.limit(limit)).all()
    return {"items": [{**serialize_offer(db, offer, coach), "moderation_status": offer.moderation_status} for offer, coach in rows]}


def moderate_offer(
    db: Session, *, admin_user: User, offer_id: str, moderation_status: Literal["approved", "flagged", "suspended"], note: str = ""
) -> dict[str, Any]:
    """Approve, flag, or suspend a marketplace offer and write AuditLog."""
    offer = db.get(Offer, offer_id)
    if offer is None:
        raise VitalAppError(status_code=404, error_code="offer_not_found", title="Offer Not Found", detail="Marketplace offer not found.")
    try:
        parsed = OfferModerationStatus(moderation_status.strip().lower())
    except ValueError as exc:
        raise VitalAppError(status_code=422, error_code="invalid_moderation_status", title="Invalid Moderation Status", detail=f"Unsupported offer moderation status: {moderation_status!r}.") from exc

    offer.moderation_status = parsed.value
    match parsed:
        case OfferModerationStatus.APPROVED:
            offer.is_active = True
        case OfferModerationStatus.FLAGGED:
            pass
        case OfferModerationStatus.SUSPENDED:
            offer.is_active = False
        case unreachable:
            assert_never(unreachable)

    record_audit(db, actor_user_id=admin_user.id, action="COACH_OFFER_MODERATED", target_type="offer", target_id=offer.id, details={"moderation_status": parsed.value, "note": note})
    emit_event(db, event_type="COACH_OFFER_MODERATED", aggregate_type="offer", aggregate_id=offer.id, payload={"offer_id": offer.id, "moderation_status": parsed.value})
    db.commit()
    db.refresh(offer)
    coach = db.get(CoachProfile, offer.coach_id)
    serialized = serialize_offer(db, offer, coach) if coach is not None else {"id": offer.id}
    return {**serialized, "moderation_status": offer.moderation_status, "note": note}


def list_ledger_entries(
    db: Session, *, account_code: str | None = None, journal_id: str | None = None, enrollment_id: str | None = None, limit: int = 200
) -> dict[str, Any]:
    """List immutable double-entry ledger entries with global debit/credit totals."""
    stmt = select(LedgerEntry).order_by(desc(LedgerEntry.created_at), desc(LedgerEntry.id))
    if account_code:
        stmt = stmt.where(LedgerEntry.account_code == account_code.strip())
    if journal_id:
        stmt = stmt.where(LedgerEntry.journal_id == journal_id.strip())
    if enrollment_id:
        stmt = stmt.where(LedgerEntry.enrollment_id == enrollment_id.strip())
    rows = db.scalars(stmt.limit(limit)).all()
    debits = int(db.scalar(select(func.coalesce(func.sum(LedgerEntry.amount_paise), 0)).where(LedgerEntry.direction == "debit")) or 0)
    credits = int(db.scalar(select(func.coalesce(func.sum(LedgerEntry.amount_paise), 0)).where(LedgerEntry.direction == "credit")) or 0)
    return {
        "items": [
            {
                "id": e.id, "journal_id": e.journal_id, "account_code": e.account_code, "direction": e.direction,
                "amount_paise": e.amount_paise, "currency": e.currency, "user_id": e.user_id, "coach_id": e.coach_id,
                "enrollment_id": e.enrollment_id, "payout_id": e.payout_id, "reference_type": e.reference_type,
                "reference_id": e.reference_id, "description": e.description, "idempotency_key": e.idempotency_key,
                "created_at": format_utc_iso(e.created_at),
            }
            for e in rows
        ],
        "summary": {"global_debits_paise": debits, "global_credits_paise": credits, "balanced": debits == credits},
    }


def list_invoices(db: Session, *, coach_id: str | None = None, status: str | None = None, limit: int = 200) -> dict[str, Any]:
    """List GST invoices for admin finance inspection."""
    stmt = select(Invoice).order_by(desc(Invoice.issued_at))
    if coach_id:
        stmt = stmt.where(Invoice.coach_id == coach_id.strip())
    if status:
        stmt = stmt.where(Invoice.status == status.strip().lower())
    return {"items": [serialize_invoice(inv) for inv in db.scalars(stmt.limit(limit)).all()]}


def list_payouts(db: Session, *, coach_id: str | None = None, status: str | None = None, limit: int = 200) -> dict[str, Any]:
    """List coach payouts for admin T+7 settlement operations."""
    stmt = select(Payout).order_by(desc(Payout.created_at))
    if coach_id:
        stmt = stmt.where(Payout.coach_id == coach_id.strip())
    if status:
        stmt = stmt.where(Payout.status == status.strip().lower())
    return {"items": [serialize_payout(po) for po in db.scalars(stmt.limit(limit)).all()]}
