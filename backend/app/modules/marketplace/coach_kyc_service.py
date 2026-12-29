"""Coach Marketplace KYC application, private credential storage, and verified coach RBAC."""

from __future__ import annotations

import base64
import binascii
import re
from pathlib import Path
from typing import Any

from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db, new_uuid
from app.core.errors import VitalAppError
from app.core.feature_flags import is_enabled
from app.core.outbox import emit_event, record_audit
from app.core.permissions import AuthenticatedUser, get_current_user
from app.core.storage import storage
from app.modules.identity.models import User
from app.modules.marketplace.models import CoachCredential, CoachProfile
from app.modules.marketplace.schemas import CoachApplyRequest, CoachCredentialUploadRequest
from app.modules.marketplace.serializers import serialize_coach_private, serialize_credential


def _slugify(display_name: str, user_id: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", display_name.lower()).strip("-")[:48] or "coach"
    return f"{base}-{user_id[:6]}"


def _safe_filename(filename: str) -> str:
    clean = Path(filename.replace("\\", "/")).name
    sanitized = re.sub(r"[^a-zA-Z0-9._-]+", "_", clean).strip("._")
    return sanitized[:80] or "credential.pdf"


def _build_disclosure(
    payload: CoachApplyRequest, slug: str, pan_last4: str | None, prev_configs: dict[str, Any]
) -> dict[str, Any]:
    settings = get_settings()
    return {
        "seller_handle": f"@{slug}",
        "legal_name": payload.legal_name,
        "display_name": payload.display_name,
        "country": payload.country.upper(),
        "city": payload.city,
        "grievance_contact": payload.grievance_contact_email or settings.grievance_officer_email,
        "grievance_officer": settings.grievance_officer_name,
        "grievance_address": settings.grievance_officer_address,
        "pan_last4": pan_last4,
        "pan_masked": f"XXXXXX{pan_last4}" if pan_last4 else None,
        "gstin_provided": bool(payload.gstin),
        "scope_acknowledgement": "Non-diagnostic coaching and wellness education only; does not replace licensed medical care.",
        "zero_supplements_pledge": True,
        "ecommerce_rules_2020_compliant": True,
        "is_demo": False,
        "offer_configs": prev_configs,
    }


def apply_or_update_coach(db: Session, user: User, payload: CoachApplyRequest) -> dict[str, Any]:
    """Create or update a CoachProfile application with masked PAN and E-Commerce 2020 disclosures."""
    if not is_enabled(db, "coach_marketplace", default=True):
        raise VitalAppError(
            status_code=403,
            error_code="coach_marketplace_disabled",
            title="Marketplace Disabled",
            detail="Coach marketplace is currently disabled.",
        )

    existing = db.scalar(select(CoachProfile).where(CoachProfile.user_id == user.id))
    desired_slug = (
        payload.slug or (existing.slug if existing else _slugify(payload.display_name, user.id))
    ).strip().lower()
    slug_owner = db.scalar(select(CoachProfile).where(CoachProfile.slug == desired_slug))
    if slug_owner is not None and slug_owner.user_id != user.id:
        raise VitalAppError(
            status_code=409,
            error_code="coach_slug_taken",
            title="Coach Handle Taken",
            detail="Requested coach handle is already in use.",
        )

    pan_last4 = payload.pan_number[-4:] if payload.pan_number else (existing.pan_last4 if existing else None)
    prev_configs = dict((existing.disclosure_json or {}).get("offer_configs") or {}) if existing else {}
    disclosure = _build_disclosure(payload, desired_slug, pan_last4, prev_configs)
    specialties = [s.strip().lower() for s in payload.specialties if s.strip()]
    languages = [lang.strip().lower() for lang in payload.languages if lang.strip()] or ["en"]

    if existing is None:
        coach = CoachProfile(
            user_id=user.id, slug=desired_slug, display_name=payload.display_name, legal_name=payload.legal_name,
            headline=payload.headline, bio=payload.bio, specialties=specialties, languages=languages,
            country=payload.country.upper(), city=payload.city, verification_status="pending",
            is_accepting_clients=payload.is_accepting_clients, disclosure_json=disclosure,
            gstin=payload.gstin, pan_verified=False, pan_last4=pan_last4,
        )
        db.add(coach)
        db.flush()
    else:
        coach = existing
        coach.slug, coach.display_name, coach.legal_name = desired_slug, payload.display_name, payload.legal_name
        coach.headline, coach.bio, coach.specialties, coach.languages = payload.headline, payload.bio, specialties, languages
        coach.country, coach.city, coach.verification_status = payload.country.upper(), payload.city, "pending"
        coach.is_accepting_clients, coach.disclosure_json = payload.is_accepting_clients, disclosure
        coach.gstin, coach.pan_last4 = payload.gstin, pan_last4
        if payload.pan_number:
            coach.pan_verified = False

    for cred in payload.credentials:
        db.add(
            CoachCredential(
                coach_id=coach.id, user_id=user.id, credential_type=cred.credential_type.strip().lower(),
                title=cred.title.strip(), issuer=cred.issuer.strip(), credential_number=cred.credential_number,
                issued_year=cred.issued_year, document_storage_key=cred.document_storage_key, verification_status="pending",
            )
        )

    if user.role not in {"admin", "verified_coach"}:
        user.role = "coach"

    record_audit(
        db, actor_user_id=user.id, action="COACH_KYC_APPLIED", target_type="coach_profile",
        target_id=coach.id, details={"slug": coach.slug, "pan_last4": pan_last4, "credentials_added": len(payload.credentials)},
    )
    emit_event(
        db, event_type="COACH_KYC_APPLIED", aggregate_type="coach_profile",
        aggregate_id=coach.id, payload={"coach_id": coach.id, "user_id": user.id, "verification_status": "pending"},
    )
    db.commit()
    db.refresh(coach)
    return serialize_coach_private(db, coach)


def get_my_coach_application(db: Session, user: User) -> dict[str, Any]:
    """Return authenticated user's coach KYC application and credential verification states."""
    coach = db.scalar(select(CoachProfile).where(CoachProfile.user_id == user.id))
    if coach is None:
        raise VitalAppError(
            status_code=404,
            error_code="coach_profile_not_found",
            title="Coach Application Not Found",
            detail="No coach marketplace application found for this account.",
        )
    return serialize_coach_private(db, coach)


def upload_coach_credential(
    db: Session, user: User, payload: CoachCredentialUploadRequest, *, raw_file_bytes: bytes | None = None
) -> dict[str, Any]:
    """Store credential evidence bytes in vital-evidence-private and create pending CoachCredential."""
    coach = db.scalar(select(CoachProfile).where(CoachProfile.user_id == user.id))
    if coach is None:
        raise VitalAppError(
            status_code=404,
            error_code="coach_profile_not_found",
            title="Coach Application Not Found",
            detail="Apply as a coach before uploading credential documents.",
        )

    cred_id = new_uuid()
    doc_bytes = raw_file_bytes
    if doc_bytes is None and payload.content_base64:
        try:
            doc_bytes = base64.b64decode(payload.content_base64, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise VitalAppError(
                status_code=400,
                error_code="invalid_base64",
                title="Invalid Credential File",
                detail="Credential document payload is not valid base64.",
            ) from exc

    storage_key: str | None = None
    if doc_bytes is not None:
        storage_key = f"coaches/{user.id}/{cred_id}_{_safe_filename(payload.filename)}"
        storage.put_bytes(bucket=storage.evidence_bucket, key=storage_key, data=doc_bytes)

    cred = CoachCredential(
        id=cred_id, coach_id=coach.id, user_id=user.id, credential_type=payload.credential_type.strip().lower(),
        title=payload.title.strip(), issuer=payload.issuer.strip(), credential_number=payload.credential_number,
        issued_year=payload.issued_year, document_storage_key=storage_key, verification_status="pending",
    )
    db.add(cred)
    record_audit(
        db, actor_user_id=user.id, action="COACH_CREDENTIAL_UPLOADED", target_type="coach_credential",
        target_id=cred.id, details={"coach_id": coach.id, "credential_type": cred.credential_type, "has_document": bool(storage_key)},
    )
    db.commit()
    db.refresh(cred)
    return serialize_credential(cred, include_private=True)


def require_verified_coach(
    user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)
) -> CoachProfile:
    """FastAPI dependency enforcing an active verified CoachProfile."""
    coach = db.scalar(select(CoachProfile).where(CoachProfile.user_id == user.id))
    if coach is None or coach.verification_status != "verified":
        raise VitalAppError(
            status_code=403,
            error_code="verified_coach_required",
            title="Verified Coach Required",
            detail="An approved verified coach profile is required to access this endpoint.",
        )
    return coach
