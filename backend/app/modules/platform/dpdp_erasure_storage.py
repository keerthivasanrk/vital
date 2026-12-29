"""Storage-object closure, leaderboard scrubbing, and audit-log PII redaction for DPDP erasure."""

from urllib.parse import urlparse

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.errors import VitalAppError
from app.core.outbox import AuditLog
from app.core.storage import storage
from app.modules.gamification.models import LeaderboardSnapshot
from app.modules.identity.models import User, UserProfile
from app.modules.marketplace.models import CoachCredential, CoachProfile
from app.modules.platform.models import DataExportJob
from app.modules.social.models import Post, Story
from app.modules.verification.models import ActivityEvidence


def extract_internal_media_target(raw_url: str | None) -> tuple[str, str] | None:
    """Extract (bucket, key) from internal /media/<bucket>/<key> or s3://<bucket>/<key> URLs."""
    if not raw_url or not raw_url.strip():
        return None
    parsed = urlparse(raw_url.strip())
    if parsed.scheme == "s3":
        bucket = parsed.netloc.strip()
        key = parsed.path.lstrip("/")
        return (bucket, key) if bucket and key else None
    path = parsed.path.strip()
    if not path.startswith("/media/"):
        return None
    remainder = path[len("/media/") :]
    if "/" not in remainder:
        return None
    bucket, key = remainder.split("/", 1)
    if bucket in {storage.evidence_bucket, storage.social_bucket} and key:
        return bucket, key
    return None


def _collect_storage_targets(db: Session, user_id: str) -> list[tuple[str, str]]:
    targets: list[tuple[str, str]] = []
    seen: set[tuple[str, str]] = set()

    def _add(bucket: str | None, key: str | None) -> None:
        if not bucket or not key:
            return
        clean_key = key.strip()
        if not clean_key or bucket == "mux" or clean_key.startswith(("http://", "https://")):
            return
        pair = (bucket, clean_key)
        if pair not in seen:
            seen.add(pair)
            targets.append(pair)

    for ev in db.scalars(select(ActivityEvidence).where(ActivityEvidence.user_id == user_id)).all():
        _add(ev.storage_bucket, ev.storage_key)

    coach = db.scalar(select(CoachProfile).where(CoachProfile.user_id == user_id))
    cred_cond = (
        or_(CoachCredential.user_id == user_id, CoachCredential.coach_id == coach.id)
        if coach is not None
        else (CoachCredential.user_id == user_id)
    )
    for cred in db.scalars(select(CoachCredential).where(cred_cond)).all():
        _add(storage.evidence_bucket, cred.document_storage_key)

    for post in db.scalars(select(Post).where(Post.user_id == user_id)).all():
        for media in post.media:
            asset_bucket = (
                storage.social_bucket if media.storage_bucket == "mux" else media.storage_bucket
            )
            if media.storage_bucket != "mux":
                _add(media.storage_bucket, media.storage_key)
            _add(asset_bucket, media.thumbnail_key)
            _add(asset_bucket, media.caption_vtt_key)

    for story in db.scalars(select(Story).where(Story.user_id == user_id)).all():
        if isinstance(story.card_payload, dict):
            raw_key = story.card_payload.get("media_key")
            if isinstance(raw_key, str):
                _add(storage.social_bucket, raw_key)
            raw_url = story.card_payload.get("media_url")
            if isinstance(raw_url, str):
                parsed = extract_internal_media_target(raw_url)
                if parsed is not None:
                    _add(parsed[0], parsed[1])

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    if profile is not None:
        parsed_avatar = extract_internal_media_target(profile.avatar_url)
        if parsed_avatar is not None:
            _add(parsed_avatar[0], parsed_avatar[1])

    for job in db.scalars(select(DataExportJob).where(DataExportJob.user_id == user_id)).all():
        _add(storage.evidence_bucket, job.file_storage_key)
    for listed_key in storage.list_keys(storage.evidence_bucket, f"exports/{user_id}/"):
        _add(storage.evidence_bucket, listed_key)

    return targets


def purge_user_storage_objects(db: Session, user_id: str) -> int:
    """Delete every user-owned media, credential, avatar, and export object in storage."""
    deleted_count = 0
    for bucket, key in _collect_storage_targets(db, user_id):
        try:
            if storage.delete_object(bucket=bucket, key=key):
                deleted_count += 1
        except VitalAppError:
            continue
    return deleted_count


def purge_derived_and_redact_audit(
    db: Session, user: User, *, username: str | None = None
) -> int:
    """Purge user entries from LeaderboardSnapshots and redact PII in prior AuditLog rows."""
    purged_count = 0
    for snap in db.scalars(select(LeaderboardSnapshot)).all():
        if not isinstance(snap.rankings, list):
            continue
        filtered = [
            entry
            for entry in snap.rankings
            if not (
                isinstance(entry, dict)
                and (
                    entry.get("user_id") == user.id
                    or (username is not None and entry.get("username") == username)
                )
            )
        ]
        removed = len(snap.rankings) - len(filtered)
        if removed > 0:
            purged_count += removed
            if not filtered:
                db.delete(snap)
            else:
                snap.rankings = filtered

    audit_rows = db.scalars(
        select(AuditLog).where(
            or_(AuditLog.actor_user_id == user.id, AuditLog.target_id == user.id)
        )
    ).all()
    for row in audit_rows:
        row.details = {
            "summary": "USER_ERASED",
            "dpdp_redacted": True,
            "original_action": row.action,
        }
        purged_count += 1

    return purged_count
