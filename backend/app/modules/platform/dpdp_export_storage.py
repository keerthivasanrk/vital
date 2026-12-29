"""Portable JSON/CSV artifact storage and security metadata serialization for DPDP export."""

import csv
import io
import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.storage import storage
from app.modules.identity.models import RefreshToken, User, UserDevice
from app.modules.identity.models_security import UserMfaFactor, UserPasskey


def build_identity_security_export_section(db: Session, user: User) -> dict[str, Any]:
    """Serialize non-secret MFA, passkey, device, and active session metadata for DPDP export."""
    mfa_factors = db.scalars(select(UserMfaFactor).where(UserMfaFactor.user_id == user.id)).all()
    passkeys = db.scalars(select(UserPasskey).where(UserPasskey.user_id == user.id)).all()
    devices = db.scalars(select(UserDevice).where(UserDevice.user_id == user.id)).all()
    sessions = db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id)).all()

    return {
        "mfa_factors": [
            {
                "id": f.id,
                "factor_type": f.factor_type,
                "verified_at": format_utc_iso(f.verified_at),
                "created_at": format_utc_iso(f.created_at),
            }
            for f in mfa_factors
        ],
        "passkeys": [
            {
                "id": pk.id,
                "device_label": pk.device_label,
                "transports": pk.transports_json,
                "last_used_at": format_utc_iso(pk.last_used_at),
                "created_at": format_utc_iso(pk.created_at),
            }
            for pk in passkeys
        ],
        "devices": [
            {
                "id": d.id,
                "platform": d.platform,
                "health_provider": d.health_provider,
                "biometric_app_lock_enabled": d.biometric_app_lock_enabled,
                "is_revoked": d.is_revoked,
                "revoked_at": format_utc_iso(d.revoked_at),
                "last_seen_at": format_utc_iso(d.last_seen_at),
            }
            for d in devices
        ],
        "sessions": [
            {
                "id": s.id,
                "session_label": s.session_label,
                "platform": s.platform,
                "ip_prefix": s.ip_prefix,
                "created_at": format_utc_iso(s.created_at),
                "expires_at": format_utc_iso(s.expires_at),
                "revoked_at": format_utc_iso(s.revoked_at),
                "last_used_at": format_utc_iso(s.last_used_at),
            }
            for s in sessions
        ],
    }


def _render_summary_csv(bundle: dict[str, Any]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["section", "record_count", "summary_json"])
    for section, value in bundle.items():
        if isinstance(value, list):
            count = len(value)
        elif value is None:
            count = 0
        else:
            count = 1
        writer.writerow([section, count, json.dumps(value, sort_keys=True, default=str)])
    return buf.getvalue().encode("utf-8")


def write_dpdp_export_artifacts(
    user_id: str, job_id: str, bundle: dict[str, Any]
) -> tuple[str, str]:
    """Persist JSON and CSV portable DPDP archives in the private evidence bucket."""
    json_key = f"exports/{user_id}/{job_id}.json"
    csv_key = f"exports/{user_id}/{job_id}.csv"
    json_bytes = json.dumps(bundle, indent=2, sort_keys=True, default=str).encode("utf-8")
    csv_bytes = _render_summary_csv(bundle)
    storage.put_bytes(bucket=storage.evidence_bucket, key=json_key, data=json_bytes)
    storage.put_bytes(bucket=storage.evidence_bucket, key=csv_key, data=csv_bytes)
    return json_key, csv_key
