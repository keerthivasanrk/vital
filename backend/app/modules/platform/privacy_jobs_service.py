"""DPDP export polling/download, step-up verification, cooling-off erasure, and batch purge."""

from __future__ import annotations

import json
from datetime import timedelta
from typing import Any, Final

import jwt
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import record_audit
from app.core.security import decode_step_up_token, verify_password
from app.core.storage import storage
from app.modules.identity.mfa_service import verify_mfa_code
from app.modules.identity.models import User, UserSettings
from app.modules.platform.dpdp_erasure import delete_user_account_dpdp
from app.modules.platform.dpdp_erasure_marketplace import STATUTORY_FINANCIAL_RETENTION_NOTICE
from app.modules.platform.models import AccountDeletionJob, DataExportJob

ALLOWED_REASON_CODES: Final[frozenset[str]] = frozenset(
    {"no_longer_needed", "privacy_preference", "switching_app", "other"}
)


class DeletionScheduleRequest(BaseModel):
    model_config = ConfigDict(frozen=True)
    step_up_token: str | None = Field(default=None, max_length=2048)
    password: str | None = Field(default=None, max_length=128)
    code: str | None = Field(default=None, max_length=32)
    reason_code: str | None = Field(default=None, max_length=64)


class DeletionConfirmRequest(BaseModel):
    model_config = ConfigDict(frozen=True)
    step_up_token: str | None = Field(default=None, max_length=2048)
    password: str | None = Field(default=None, max_length=128)
    code: str | None = Field(default=None, max_length=32)
    reason_code: str | None = Field(default=None, max_length=64)
    require_step_up: bool = False


def _err(status_code: int, error_code: str, title: str, detail: str) -> VitalAppError:
    return VitalAppError(status_code=status_code, error_code=error_code, title=title, detail=detail)


def normalize_reason_code(reason_code: str | None) -> str | None:
    """Normalize optional deletion reason into the bounded zero-shame enum."""
    if reason_code is None:
        return None
    cleaned = reason_code.strip().lower().replace("-", "_").replace(" ", "_")
    if not cleaned:
        return None
    return cleaned if cleaned in ALLOWED_REASON_CODES else "other"


def _verify_step_up_credentials(
    db: Session, user: User, *, step_up_token: str | None, password: str | None, code: str | None, required: bool
) -> bool:
    token_val = step_up_token.strip() if step_up_token and step_up_token.strip() else None
    password_val = password if password and password.strip() else None
    code_val = code.strip() if code and code.strip() else None
    if not any(v is not None for v in (token_val, password_val, code_val)):
        if required:
            raise _err(403, "step_up_required", "Step-Up Verification Required", "Provide a valid step_up_token, password, or 2FA code to continue.")
        return False

    if token_val is not None:
        try:
            claims = decode_step_up_token(token_val)
        except jwt.PyJWTError as exc:
            raise _err(403, "step_up_required", "Step-Up Verification Required", "Step-up token is invalid or expired.") from exc
        if claims.get("sub") != user.id:
            raise _err(403, "step_up_required", "Step-Up Verification Required", "Step-up token does not belong to the authenticated user.")
    if password_val is not None and not verify_password(password_val, user.password_hash):
        raise _err(403, "step_up_required", "Step-Up Verification Required", "Password step-up verification failed.")
    if code_val is not None and not verify_mfa_code(db, user, code_val, commit=False):
        raise _err(403, "step_up_required", "Step-Up Verification Required", "Two-factor authentication code verification failed.")
    return True


def _serialize_deletion_summary(job: AccountDeletionJob | None) -> dict[str, Any]:
    if job is None:
        return {
            "deletion_job_id": None, "status": "none", "scheduled_purge_at": None,
            "cancelled_at": None, "purged_at": None, "step_up_verified": False,
            "reason_code": None, "requested_at": None, "retention_notice": STATUTORY_FINANCIAL_RETENTION_NOTICE,
        }
    return {
        "deletion_job_id": job.id, "status": job.status,
        "scheduled_purge_at": format_utc_iso(job.scheduled_purge_at),
        "cancelled_at": format_utc_iso(job.cancelled_at), "purged_at": format_utc_iso(job.purged_at),
        "step_up_verified": bool(job.step_up_verified), "reason_code": job.reason,
        "requested_at": format_utc_iso(job.requested_at), "retention_notice": STATUTORY_FINANCIAL_RETENTION_NOTICE,
    }


def get_export_job_status(db: Session, user: User, job_id: str) -> dict[str, Any]:
    """Return owner-scoped DPDP DataExportJob status and download endpoint metadata."""
    job = db.scalar(select(DataExportJob).where(DataExportJob.id == job_id, DataExportJob.user_id == user.id))
    if job is None:
        raise _err(404, "export_job_not_found", "Export Job Not Found", "Data export job not found.")
    prefix = get_settings().api_v1_prefix.rstrip("/")
    return {
        "export_job_id": job.id, "status": job.status, "export_format": job.export_format,
        "created_at": format_utc_iso(job.requested_at), "completed_at": format_utc_iso(job.completed_at),
        "download_expires_at": format_utc_iso(job.download_expires_at),
        "download_url": f"{prefix}/privacy/export/{job.id}/download" if job.status == "completed" else None,
    }


def get_export_job_download_bytes(db: Session, user: User, job_id: str) -> tuple[str, bytes]:
    """Validate ownership and expiry of a DataExportJob and return JSON archive bytes."""
    job = db.scalar(select(DataExportJob).where(DataExportJob.id == job_id, DataExportJob.user_id == user.id))
    if job is None:
        raise _err(404, "export_job_not_found", "Export Job Not Found", "Data export job not found.")
    expires_at = ensure_utc(job.download_expires_at)
    if expires_at is not None and expires_at <= utcnow():
        raise _err(410, "export_download_expired", "Export Download Expired", "This data export download window has expired.")
    if job.status != "completed":
        raise _err(409, "export_not_ready", "Export Not Ready", "Data export is not ready for download.")
    raw = storage.read_bytes(bucket=storage.evidence_bucket, key=job.file_storage_key) if job.file_storage_key else None
    if raw is None:
        raw = json.dumps(job.export_payload, indent=2, sort_keys=True, default=str).encode("utf-8")
    return f"vital-dpdp-export-{job.id}.json", raw


def schedule_account_deletion(db: Session, user: User, payload: DeletionScheduleRequest | None) -> dict[str, Any]:
    """Verify step-up credentials and schedule cooling-off account deletion."""
    req = payload or DeletionScheduleRequest()
    _verify_step_up_credentials(db, user, step_up_token=req.step_up_token, password=req.password, code=req.code, required=True)
    reason_code = normalize_reason_code(req.reason_code)
    existing = db.scalar(
        select(AccountDeletionJob)
        .where(AccountDeletionJob.user_id == user.id, AccountDeletionJob.status == "scheduled")
        .order_by(desc(AccountDeletionJob.requested_at))
    )
    if existing is not None:
        if reason_code is not None:
            existing.reason = reason_code
        existing.step_up_verified = True
        db.commit()
        return _serialize_deletion_summary(existing)

    now = utcnow()
    purge_at = now + timedelta(days=get_settings().deletion_grace_days)
    job = AccountDeletionJob(
        user_id=user.id, status="scheduled", reason=reason_code,
        scheduled_purge_at=purge_at, step_up_verified=True, requested_at=now,
    )
    db.add(job)
    db.flush()
    record_audit(
        db, actor_user_id=user.id, action="DPDP_ERASURE_SCHEDULED", target_type="account_deletion_job",
        target_id=job.id, details={"scheduled_purge_at": format_utc_iso(purge_at), "reason_code": reason_code},
    )
    db.commit()
    return _serialize_deletion_summary(job)


def cancel_scheduled_deletion(db: Session, user: User) -> dict[str, Any]:
    """Cancel an open scheduled DPDP account deletion request during the cooling-off window."""
    job = db.scalar(
        select(AccountDeletionJob)
        .where(AccountDeletionJob.user_id == user.id, AccountDeletionJob.status == "scheduled")
        .order_by(desc(AccountDeletionJob.requested_at))
    )
    if job is None:
        raise _err(404, "scheduled_deletion_not_found", "No Scheduled Deletion", "No open scheduled account deletion request found.")
    now = utcnow()
    job.status, job.cancelled_at = "cancelled", now
    record_audit(
        db, actor_user_id=user.id, action="DPDP_ERASURE_CANCELLED", target_type="account_deletion_job",
        target_id=job.id, details={"cancelled_at": format_utc_iso(now)},
    )
    db.commit()
    return _serialize_deletion_summary(job)


def get_account_deletion_status(db: Session, user: User) -> dict[str, Any]:
    """Return the user's latest AccountDeletionJob summary or status='none'."""
    job = db.scalar(
        select(AccountDeletionJob)
        .where(AccountDeletionJob.user_id == user.id)
        .order_by(desc(AccountDeletionJob.requested_at), desc(AccountDeletionJob.id))
    )
    return _serialize_deletion_summary(job)


def confirm_immediate_deletion(
    db: Session, user: User, payload: DeletionConfirmRequest | None, *, reason: str | None = None
) -> dict[str, Any]:
    """Enforce conditional step-up verification and execute immediate cascading DPDP erasure."""
    req = payload or DeletionConfirmRequest()
    settings_row = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    two_factor = bool(settings_row is not None and settings_row.two_factor_enabled)
    step_up_verified = _verify_step_up_credentials(
        db, user, step_up_token=req.step_up_token, password=req.password, code=req.code,
        required=two_factor or req.require_step_up,
    )
    return delete_user_account_dpdp(
        db, user, reason=reason or normalize_reason_code(req.reason_code), step_up_verified=step_up_verified
    )


def execute_due_scheduled_deletions(db: Session) -> dict[str, Any]:
    """Execute cascading DPDP erasure for all overdue scheduled AccountDeletionJob rows."""
    now = utcnow()
    scheduled_jobs = db.scalars(
        select(AccountDeletionJob).where(AccountDeletionJob.status == "scheduled").order_by(AccountDeletionJob.scheduled_purge_at.asc())
    ).all()
    completed_ids: list[str] = []
    for job in scheduled_jobs:
        purge_at = ensure_utc(job.scheduled_purge_at)
        if purge_at is None or purge_at > now:
            continue
        user = db.get(User, job.user_id)
        if user is None or user.deleted_at is not None:
            job.status, job.purged_at = "completed", job.purged_at or now
            db.commit()
            completed_ids.append(job.id)
            continue
        delete_user_account_dpdp(db, user, reason=job.reason, step_up_verified=bool(job.step_up_verified), deletion_job=job)
        completed_ids.append(job.id)
    return {"processed": len(completed_ids), "completed_job_ids": completed_ids}
