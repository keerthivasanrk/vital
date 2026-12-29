"""API routes for Ethical Coach Marketplace: KYC, discovery, offers, enrollments, consents, reviews."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Header, Query, Request, status
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile

from app.core.database import get_db, new_uuid
from app.core.errors import VitalAppError
from app.core.outbox import execute_idempotent
from app.core.permissions import get_current_user
from app.modules.identity.models import User
from app.modules.marketplace import (
    coach_kyc_service,
    consent_grant_service,
    enrollment_service,
    offers_service,
    reviews_service,
    seed_marketplace,
)
from app.modules.marketplace.models import CoachProfile
from app.modules.marketplace.schemas import (
    CoachApplyRequest,
    CoachCredentialUploadRequest,
    ConsentGrantUpdateRequest,
    EnrollmentCheckoutRequest,
    OfferCreateRequest,
    ReviewCreateRequest,
)

marketplace_router = APIRouter(prefix="/marketplace", tags=["marketplace"])


@marketplace_router.get("/coaches")
def list_coaches(
    query: str | None = Query(default=None, max_length=120),
    specialty: str | None = Query(default=None, max_length=64),
    language: str | None = Query(default=None, max_length=16),
    include_demo: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """List verified coaches for ethical marketplace discovery."""
    items = offers_service.list_verified_coaches(
        db, query=query, specialty=specialty, language=language, include_demo=include_demo
    )
    return {"items": items}


@marketplace_router.get("/coaches/me")
def my_coach_application(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """Return authenticated user's coach KYC application and credentials."""
    return coach_kyc_service.get_my_coach_application(db, user)


@marketplace_router.get("/coaches/{coach_id}")
def coach_detail(coach_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return verified coach storefront, seller disclosures, active offers, and verified reviews."""
    return offers_service.get_coach_public_detail(db, coach_id)


@marketplace_router.post("/coaches/apply")
def apply_as_coach(
    payload: CoachApplyRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Submit or update Coach Marketplace KYC application with masked PAN and Seller Disclosures."""
    return coach_kyc_service.apply_or_update_coach(db, user, payload)


@marketplace_router.post("/coaches/credentials", status_code=status.HTTP_201_CREATED)
async def upload_credential(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Upload credential proof (multipart file or base64 JSON) into private evidence storage."""
    ctype = (request.headers.get("content-type") or "").lower()
    raw_bytes: bytes | None = None
    if ctype.startswith("multipart/form-data"):
        form = await request.form()
        uploaded = form.get("file")
        if isinstance(uploaded, UploadFile):
            raw_bytes = await uploaded.read()
            filename = uploaded.filename or str(form.get("filename") or "credential.pdf")
        else:
            filename = str(form.get("filename") or "credential.pdf")
        issued_raw = form.get("issued_year")
        req = CoachCredentialUploadRequest(
            credential_type=str(form.get("credential_type") or "cpt"),
            title=str(form.get("title") or "Coaching Credential"),
            issuer=str(form.get("issuer") or "Accredited Issuer"),
            credential_number=str(form.get("credential_number")) if form.get("credential_number") else None,
            issued_year=int(str(issued_raw)) if issued_raw else None,
            filename=filename,
        )
    else:
        body = await request.json()
        if not isinstance(body, dict):
            raise VitalAppError(status_code=400, error_code="invalid_payload", title="Invalid Payload", detail="JSON body required.")
        req = CoachCredentialUploadRequest.model_validate(body)
    return coach_kyc_service.upload_coach_credential(db, user, req, raw_file_bytes=raw_bytes)


@marketplace_router.get("/offers")
def list_offers(
    query: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=48),
    offer_type: str | None = Query(default=None, max_length=32),
    language: str | None = Query(default=None, max_length=16),
    modality: str | None = Query(default=None, max_length=32),
    max_price_inr: int | None = Query(default=None, ge=1, le=500000),
    verified_only: bool = Query(default=True),
    include_demo: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Search active marketplace offers with verified coach and zero-supplement guarantees."""
    items = offers_service.list_marketplace_offers(
        db,
        query=query,
        category=category,
        offer_type=offer_type,
        language=language,
        modality=modality,
        max_price_inr=max_price_inr,
        verified_only=verified_only,
        include_demo=include_demo,
    )
    return {"items": items}


@marketplace_router.post("/offers", status_code=status.HTTP_201_CREATED)
def publish_offer(
    payload: OfferCreateRequest,
    coach: CoachProfile = Depends(coach_kyc_service.require_verified_coach),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Publish a structured coaching offer (requires verified coach and MNT dietitian gate if applicable)."""
    return offers_service.create_offer(db, coach, payload)


@marketplace_router.post("/enrollments", status_code=status.HTTP_201_CREATED)
def create_enrollment(
    payload: EnrollmentCheckoutRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Enroll an 18+ adult user in a coaching offer idempotently with unticked default ConsentGrant."""
    effective_key = idempotency_key or new_uuid()
    return execute_idempotent(
        db,
        user_id=user.id,
        scope="marketplace:enroll",
        idempotency_key=idempotency_key,
        payload=payload,
        fn=lambda: enrollment_service.enroll_in_offer(
            db, user, payload, idempotency_key=effective_key
        ),
    )


@marketplace_router.get("/enrollments/me")
def get_my_enrollments(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """List current user's coaching enrollments and Coach Pass consent states."""
    return {"items": enrollment_service.list_my_enrollments(db, user)}


@marketplace_router.put("/enrollments/{enrollment_id}/consent")
def update_enrollment_consent(
    enrollment_id: str,
    payload: ConsentGrantUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Grant or update time-bound, scope-limited Coach Pass data consent."""
    return consent_grant_service.grant_or_update_consent(
        db,
        user,
        enrollment_id,
        scopes=payload.scopes,
        granted=payload.granted,
        duration_days=payload.duration_days,
        include_body_metrics=payload.include_body_metrics,
    )


@marketplace_router.post("/consents/{grant_id}/revoke")
def revoke_consent(
    grant_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Immediately revoke a Coach Pass ConsentGrant in one tap."""
    return consent_grant_service.revoke_consent_grant(db, user, grant_id)


@marketplace_router.post("/reviews", status_code=status.HTTP_201_CREATED)
def submit_review(
    payload: ReviewCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Submit a verified-client rating and review tied to an active/completed enrollment."""
    return reviews_service.create_verified_review(
        db, user, enrollment_id=payload.enrollment_id, rating=payload.rating, comment=payload.comment
    )


@marketplace_router.post("/seed")
def seed_marketplace_demo(
    _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """Idempotently seed clearly labeled demo coaches & offers outside production."""
    return seed_marketplace.seed_demo_marketplace(db)
