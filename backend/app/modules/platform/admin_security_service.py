"""Admin security operations: sanitized AuditLog viewer, masked user RBAC, and compliance summary."""

from __future__ import annotations

from typing import Any

from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import ensure_utc, format_utc_iso, utcnow
from app.core.encryption import mask_email
from app.core.feature_flags import is_enabled
from app.core.outbox import AuditLog, record_audit
from app.modules.identity.models import RefreshToken, User, UserProfile, UserSettings
from app.modules.identity.models_security import UserPasskey
from app.modules.platform.admin_security_helpers import (
    ALLOWED_USER_ROLES,
    PENTEST_STATUS_NOTICE,
    get_active_target_user,
    mask_phone,
    scrub_audit_value,
    sec_err,
)
from app.modules.platform.models import AccountDeletionJob


def list_audit_logs(
    db: Session,
    *,
    action: str | None = None,
    target_type: str | None = None,
    actor_user_id: str | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    """Return scrubbed AuditLog entries with masked actor emails and UTC ISO-8601 timestamps."""
    stmt = select(AuditLog)
    if action and action.strip():
        stmt = stmt.where(AuditLog.action == action.strip())
    if target_type and target_type.strip():
        stmt = stmt.where(AuditLog.target_type == target_type.strip())
    if actor_user_id and actor_user_id.strip():
        stmt = stmt.where(AuditLog.actor_user_id == actor_user_id.strip())

    rows = db.scalars(stmt.order_by(desc(AuditLog.created_at), desc(AuditLog.id)).limit(limit)).all()
    actor_ids = {r.actor_user_id for r in rows if r.actor_user_id}
    actors = {u.id: u for u in db.scalars(select(User).where(User.id.in_(actor_ids))).all()} if actor_ids else {}

    items = []
    for row in rows:
        actor = actors.get(row.actor_user_id) if row.actor_user_id else None
        actor_email = mask_email(actor.email) if actor is not None and actor.deleted_at is None else None
        items.append({
            "id": row.id, "actor_user_id": row.actor_user_id,
            "actor_email_masked": actor_email, "actor_role": actor.role if actor is not None else None,
            "action": row.action, "target_type": row.target_type, "target_id": row.target_id,
            "details": scrub_audit_value(row.details or {}), "created_at": format_utc_iso(row.created_at),
        })
    return {"items": items, "total": len(items)}


def list_masked_users(
    db: Session, *, query: str | None = None, role: str | None = None, limit: int = 50
) -> dict[str, Any]:
    """Return PII-masked operational user rows without raw credentials, contacts, or health logs."""
    stmt = select(User).outerjoin(UserProfile, UserProfile.user_id == User.id).where(User.deleted_at.is_(None))
    if role and role.strip():
        stmt = stmt.where(User.role == role.strip())
    if query and query.strip():
        pat = f"%{query.strip()}%"
        stmt = stmt.where(
            or_(User.id.ilike(pat), User.email.ilike(pat), User.phone.ilike(pat), UserProfile.display_name.ilike(pat), UserProfile.username.ilike(pat))
        )

    users = db.scalars(stmt.order_by(desc(User.created_at), User.id).limit(limit)).all()
    if not users:
        return {"items": [], "total": 0}

    user_ids = [u.id for u in users]
    profiles = {p.user_id: p for p in db.scalars(select(UserProfile).where(UserProfile.user_id.in_(user_ids))).all()}
    settings_map = {s.user_id: s for s in db.scalars(select(UserSettings).where(UserSettings.user_id.in_(user_ids))).all()}
    passkey_counts = {
        uid: int(cnt)
        for uid, cnt in db.execute(select(UserPasskey.user_id, func.count(UserPasskey.id)).where(UserPasskey.user_id.in_(user_ids)).group_by(UserPasskey.user_id)).all()
    }
    now = utcnow()
    session_counts: dict[str, int] = {}
    for uid, exp in db.execute(select(RefreshToken.user_id, RefreshToken.expires_at).where(RefreshToken.user_id.in_(user_ids), RefreshToken.revoked_at.is_(None))).all():
        if (exp_utc := ensure_utc(exp)) is not None and exp_utc > now:
            session_counts[uid] = session_counts.get(uid, 0) + 1

    items = [
        {
            "id": u.id, "email_masked": mask_email(u.email), "phone_masked": mask_phone(u.phone),
            "display_name": profiles[u.id].display_name if u.id in profiles else "",
            "role": u.role, "is_active": bool(u.is_active), "auth_provider": u.auth_provider,
            "two_factor_enabled": bool(settings_map[u.id].two_factor_enabled) if u.id in settings_map else False,
            "passkeys_count": passkey_counts.get(u.id, 0),
            "active_sessions_count": session_counts.get(u.id, 0),
            "failed_login_attempts": int(u.failed_login_attempts),
            "locked_until": format_utc_iso(u.locked_until),
            "last_login_at": format_utc_iso(u.last_login_at),
            "created_at": format_utc_iso(u.created_at),
        }
        for u in users
    ]
    return {"items": items, "total": len(items)}


def update_user_role_admin(
    db: Session, *, admin: User, target_user_id: str, new_role: str, note: str
) -> dict[str, Any]:
    """Update a user's RBAC role while protecting self-admin and last-admin invariants."""
    if new_role not in ALLOWED_USER_ROLES:
        raise sec_err(400, "invalid_role", "Invalid Role", "Unsupported RBAC role requested.")
    target = get_active_target_user(db, target_user_id)
    if target.id == admin.id and new_role != "admin":
        raise sec_err(400, "cannot_remove_own_admin_role", "Cannot Demote Self", "Administrators cannot remove their own admin role.")
    if target.role == "admin" and new_role != "admin":
        remaining = db.scalar(
            select(func.count(User.id)).where(
                User.role == "admin", User.is_active.is_(True), User.deleted_at.is_(None), User.id != target.id
            )
        ) or 0
        if remaining == 0:
            raise sec_err(409, "cannot_remove_last_admin", "Last Admin Protected", "Cannot demote the last remaining active administrator.")
    previous_role, target.role = target.role, new_role
    record_audit(
        db, actor_user_id=admin.id, action="ADMIN_ROLE_CHANGED", target_type="user",
        target_id=target.id, details={"previous_role": previous_role, "new_role": new_role, "note": note.strip()},
    )
    db.commit()
    db.refresh(target)
    return {
        "user_id": target.id, "previous_role": previous_role, "role": target.role,
        "note": note.strip(), "updated_at": format_utc_iso(target.updated_at),
    }


def set_user_suspension_admin(
    db: Session, *, admin: User, target_user_id: str, suspended: bool, reason: str
) -> dict[str, Any]:
    """Suspend or reactivate a user account and revoke all active sessions on suspension."""
    target = get_active_target_user(db, target_user_id)
    if target.id == admin.id:
        raise sec_err(400, "cannot_suspend_self", "Cannot Suspend Self", "Administrators cannot suspend or unsuspend their own account.")
    now, revoked = utcnow(), 0
    if suspended:
        target.is_active = False
        active_tokens = db.scalars(select(RefreshToken).where(RefreshToken.user_id == target.id, RefreshToken.revoked_at.is_(None))).all()
        for tok in active_tokens:
            tok.revoked_at = now
        revoked, action = len(active_tokens), "USER_SUSPENDED"
    else:
        target.is_active, action = True, "USER_REACTIVATED"

    record_audit(
        db, actor_user_id=admin.id, action=action, target_type="user", target_id=target.id,
        details={"suspended": suspended, "reason": reason.strip(), "revoked_sessions": revoked},
    )
    db.commit()
    return {
        "user_id": target.id, "is_active": bool(target.is_active),
        "suspended": suspended, "revoked_sessions": revoked, "reason": reason.strip(),
    }


def unlock_user_lockout_admin(
    db: Session, *, admin: User, target_user_id: str, note: str | None = None
) -> dict[str, Any]:
    """Reset failed login counter and clear temporary brute-force lockout for a user."""
    target = get_active_target_user(db, target_user_id)
    previous_attempts = int(target.failed_login_attempts)
    target.failed_login_attempts, target.locked_until = 0, None
    record_audit(
        db, actor_user_id=admin.id, action="USER_LOCKOUT_CLEARED", target_type="user",
        target_id=target.id, details={"previous_failed_attempts": previous_attempts, "note": (note or "").strip()},
    )
    db.commit()
    return {"user_id": target.id, "failed_login_attempts": 0, "locked_until": None, "unlocked": True}


def get_security_compliance_summary(db: Session) -> dict[str, Any]:
    """Compile live OWASP ASVS 5.0 / MASVS v2 security posture and DPDP lifecycle counters."""
    settings, now = get_settings(), utcnow()
    active_sessions = sum(
        1
        for exp in db.scalars(select(RefreshToken.expires_at).where(RefreshToken.revoked_at.is_(None))).all()
        if (exp_utc := ensure_utc(exp)) is not None and exp_utc > now
    )
    return {
        "auth_provider": settings.auth_provider,
        "rate_limit_enabled": bool(settings.rate_limit_enabled and is_enabled(db, "security_rate_limits", default=True)),
        "security_headers_enabled": True,
        "field_encryption_active": True,
        "allow_ws_query_token": bool(settings.allow_ws_query_token),
        "require_admin_2fa": bool(settings.require_admin_2fa),
        "total_users": db.scalar(select(func.count(User.id)).where(User.deleted_at.is_(None))) or 0,
        "users_with_2fa": db.scalar(select(func.count(UserSettings.id)).where(UserSettings.two_factor_enabled.is_(True))) or 0,
        "passkeys_registered": db.scalar(select(func.count(UserPasskey.id))) or 0,
        "active_sessions_count": active_sessions,
        "scheduled_deletions": db.scalar(select(func.count(AccountDeletionJob.id)).where(AccountDeletionJob.status == "scheduled")) or 0,
        "completed_deletions": db.scalar(select(func.count(AccountDeletionJob.id)).where(AccountDeletionJob.status == "completed")) or 0,
        "audit_logs_total": db.scalar(select(func.count(AuditLog.id))) or 0,
        "pending_external_pentest": True,
        "pentest_status_notice": PENTEST_STATUS_NOTICE,
    }
