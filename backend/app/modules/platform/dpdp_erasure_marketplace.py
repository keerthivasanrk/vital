"""Phase 8 DPDP erasure of marketplace PII and anonymized statutory financial retention."""

from typing import Final

from sqlalchemy import delete, or_, select, update
from sqlalchemy.orm import Session

from app.core.storage import storage
from app.modules.marketplace.models import (
    CoachCredential,
    CoachMessageMeta,
    CoachProfile,
    ConsentGrant,
    Enrollment,
    Offer,
    OfferPrice,
    Review,
)
from app.modules.marketplace.models_ledger import Invoice, LedgerEntry, Payout
from app.modules.platform.models import PaymentTransaction
from app.modules.platform.models_billing import Entitlement, PaymentEvent

STATUTORY_FINANCIAL_RETENTION_NOTICE: Final[str] = (
    "Personal profile and coaching records have been erased under DPDP Act 2023. "
    "Statutory financial, GST/TCS, TDS Sec 194-O, invoice, payout, and double-entry ledger "
    "records are retained in anonymized form ('deleted_user') as required by tax and accounting law."
)


def _scrub_tax_breakdown[T](raw: dict[str, T]) -> dict[str, T | bool]:
    """Preserve non-PII tax bps/paise figures while removing identity keys."""
    pii_keys = {"pan", "gstin", "legal_name", "email", "phone", "recipient_name", "coach_name"}
    cleaned: dict[str, T | bool] = {
        k: v for k, v in raw.items() if k.lower() not in pii_keys
    }
    cleaned["dpdp_scrubbed"] = True
    return cleaned


def erase_marketplace_and_anonymize_financials(db: Session, user_id: str) -> str:
    """Erase user-owned marketplace/entitlement PII and anonymize retained statutory records."""
    coach = db.scalar(select(CoachProfile).where(CoachProfile.user_id == user_id))
    coach_id = coach.id if coach is not None else None

    db.execute(delete(Entitlement).where(Entitlement.user_id == user_id))

    grant_cond = (
        or_(ConsentGrant.client_user_id == user_id, ConsentGrant.coach_id == coach_id)
        if coach_id
        else (ConsentGrant.client_user_id == user_id)
    )
    db.execute(delete(ConsentGrant).where(grant_cond))

    db.execute(
        delete(CoachMessageMeta).where(
            or_(
                CoachMessageMeta.sender_user_id == user_id,
                CoachMessageMeta.recipient_user_id == user_id,
            )
        )
    )

    review_cond = (
        or_(Review.author_user_id == user_id, Review.coach_id == coach_id)
        if coach_id
        else (Review.author_user_id == user_id)
    )
    db.execute(delete(Review).where(review_cond))

    cred_cond = (
        or_(CoachCredential.user_id == user_id, CoachCredential.coach_id == coach_id)
        if coach_id
        else (CoachCredential.user_id == user_id)
    )
    for cred in db.scalars(select(CoachCredential).where(cred_cond)).all():
        if cred.document_storage_key:
            storage.delete_object(bucket=storage.evidence_bucket, key=cred.document_storage_key)
    db.execute(delete(CoachCredential).where(cred_cond))
    db.execute(
        update(CoachCredential)
        .where(CoachCredential.reviewed_by_user_id == user_id)
        .values(reviewed_by_user_id=None)
    )

    db.execute(
        update(Enrollment)
        .where(Enrollment.client_user_id == user_id)
        .values(client_user_id=None, intake_answers_json={})
    )
    if coach_id is not None:
        db.execute(update(Enrollment).where(Enrollment.coach_id == coach_id).values(coach_id=None))

    # Preserve statutory financial records with all direct PII scrubbed.
    db.execute(
        update(PaymentTransaction)
        .where(PaymentTransaction.user_id == user_id)
        .values(user_id="deleted_user", meta_json={"dpdp_scrubbed": True})
    )
    db.execute(
        update(PaymentEvent)
        .where(PaymentEvent.user_id == user_id)
        .values(user_id=None, payload_json={"dpdp_scrubbed": True})
    )
    db.execute(update(LedgerEntry).where(LedgerEntry.user_id == user_id).values(user_id=None))
    if coach_id is not None:
        db.execute(update(LedgerEntry).where(LedgerEntry.coach_id == coach_id).values(coach_id=None))

    payout_cond = (
        or_(Payout.coach_user_id == user_id, Payout.coach_id == coach_id)
        if coach_id
        else (Payout.coach_user_id == user_id)
    )
    for payout in db.scalars(select(Payout).where(payout_cond)).all():
        payout.coach_user_id = None
        payout.coach_id = None
        payout.coach_label = "deleted_user"
        payout.tax_breakdown_json = _scrub_tax_breakdown(dict(payout.tax_breakdown_json))

    db.execute(
        update(Invoice)
        .where(Invoice.user_id == user_id)
        .values(user_id=None, recipient_name="deleted_user", recipient_tax_id=None)
    )
    if coach_id is not None:
        db.execute(update(Invoice).where(Invoice.coach_id == coach_id).values(coach_id=None))
        offer_ids = db.scalars(select(Offer.id).where(Offer.coach_id == coach_id)).all()
        if offer_ids:
            price_ids = db.scalars(
                select(OfferPrice.id).where(OfferPrice.offer_id.in_(offer_ids))
            ).all()
            if price_ids:
                db.execute(
                    update(Enrollment)
                    .where(Enrollment.offer_price_id.in_(price_ids))
                    .values(offer_price_id=None)
                )
            db.execute(
                update(Enrollment).where(Enrollment.offer_id.in_(offer_ids)).values(offer_id=None)
            )
            db.execute(delete(OfferPrice).where(OfferPrice.offer_id.in_(offer_ids)))
            db.execute(delete(Offer).where(Offer.id.in_(offer_ids)))
        db.delete(coach)

    return STATUTORY_FINANCIAL_RETENTION_NOTICE
