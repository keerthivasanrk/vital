"""Admin Commerce & Coach KYC API routes mounted at /api/v1/admin/commerce."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db, new_uuid
from app.core.outbox import execute_idempotent
from app.core.permissions import require_admin
from app.modules.identity.models import User
from app.modules.marketplace import (
    admin_commerce_service,
    ledger_service,
    payouts_service,
    reconciliation_service,
)

admin_commerce_router = APIRouter(prefix="/admin/commerce", tags=["admin-commerce"])


class CoachReviewRequest(BaseModel):
    decision: Literal["verified", "rejected", "suspended"]
    note: str = Field(default="", max_length=500)
    approve_credentials: bool = True
    pan_verified: bool | None = None


class OfferModerateRequest(BaseModel):
    moderation_status: Literal["approved", "flagged", "suspended"]
    note: str = Field(default="", max_length=500)


class PayoutActionRequest(BaseModel):
    action: Literal["release", "hold"]
    note: str = Field(default="", max_length=500)


class EnrollmentRefundRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


@admin_commerce_router.get("/coaches")
def list_coaches(
    verification_status: str | None = Query(default=None, max_length=24),
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """List Coach Marketplace KYC applications and verification status."""
    return admin_commerce_service.list_coaches_for_review(
        db, verification_status=verification_status, limit=limit
    )


@admin_commerce_router.post("/coaches/{coach_id}/review")
def review_coach(
    coach_id: str,
    payload: CoachReviewRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Verify, reject, or suspend a coach KYC profile and approve pending credentials."""
    return admin_commerce_service.review_coach_kyc(
        db,
        admin_user=admin,
        coach_id=coach_id,
        decision=payload.decision,
        note=payload.note,
        approve_credentials=payload.approve_credentials,
        pan_verified=payload.pan_verified,
    )


@admin_commerce_router.get("/offers")
def list_offers(
    moderation_status: str | None = Query(default=None, max_length=24),
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """List marketplace coaching offers for admin moderation."""
    return admin_commerce_service.list_offers_for_moderation(
        db, moderation_status=moderation_status, limit=limit
    )


@admin_commerce_router.post("/offers/{offer_id}/moderate")
def moderate_offer(
    offer_id: str,
    payload: OfferModerateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Approve, flag, or suspend a marketplace offer."""
    return admin_commerce_service.moderate_offer(
        db,
        admin_user=admin,
        offer_id=offer_id,
        moderation_status=payload.moderation_status,
        note=payload.note,
    )


@admin_commerce_router.get("/ledger")
def list_ledger(
    account_code: str | None = Query(default=None, max_length=64),
    journal_id: str | None = Query(default=None, max_length=64),
    enrollment_id: str | None = Query(default=None, max_length=64),
    limit: int = Query(default=200, ge=1, le=1000),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Inspect double-entry integer-paise ledger entries and global balance invariant."""
    return admin_commerce_service.list_ledger_entries(
        db,
        account_code=account_code,
        journal_id=journal_id,
        enrollment_id=enrollment_id,
        limit=limit,
    )


@admin_commerce_router.get("/ledger/export.csv")
def export_ledger_csv_route(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    """Export double-entry ledger entries as formula-injection-sanitized CSV."""
    csv_body = reconciliation_service.export_ledger_csv(db)
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="vital-ledger.csv"'},
    )


@admin_commerce_router.get("/invoices")
def list_invoices(
    coach_id: str | None = Query(default=None, max_length=64),
    status: str | None = Query(default=None, max_length=24),
    limit: int = Query(default=200, ge=1, le=1000),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """List GST invoices (SAC 999293) issued for coaching enrollments."""
    return admin_commerce_service.list_invoices(db, coach_id=coach_id, status=status, limit=limit)


@admin_commerce_router.get("/payouts")
def list_payouts(
    coach_id: str | None = Query(default=None, max_length=64),
    status: str | None = Query(default=None, max_length=24),
    limit: int = Query(default=200, ge=1, le=1000),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """List staged T+7 and settled coach payouts."""
    return admin_commerce_service.list_payouts(db, coach_id=coach_id, status=status, limit=limit)


@admin_commerce_router.get("/payouts/export.csv")
def export_payouts_csv_route(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    """Export coach payouts as formula-injection-sanitized CSV."""
    csv_body = reconciliation_service.export_payouts_csv(db)
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="vital-payouts.csv"'},
    )


@admin_commerce_router.post("/payouts/{payout_id}/action")
def action_payout(
    payout_id: str,
    payload: PayoutActionRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Release (settling balanced ledger entries) or hold a pending coach payout."""
    return payouts_service.release_or_hold_payout(
        db,
        admin_user_id=admin.id,
        payout_id=payout_id,
        action=payload.action,
        note=payload.note,
    )


@admin_commerce_router.post("/enrollments/{enrollment_id}/refund")
def refund_enrollment(
    enrollment_id: str,
    payload: EnrollmentRefundRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Refund a settled enrollment, reversing ledger balances and voiding pending payouts."""
    effective_key = idempotency_key or new_uuid()
    return execute_idempotent(
        db,
        user_id=admin.id,
        scope=f"admin:commerce:refund:{enrollment_id}",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=lambda: ledger_service.record_enrollment_refund(
            db,
            enrollment_id=enrollment_id,
            reason=payload.reason,
            actor_user_id=admin.id,
            idempotency_key=effective_key,
        ),
    )


@admin_commerce_router.get("/reconciliation")
def ledger_reconciliation(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Run double-entry ledger, enrollment, payment transaction, and payout reconciliation."""
    return reconciliation_service.run_ledger_reconciliation(db)
