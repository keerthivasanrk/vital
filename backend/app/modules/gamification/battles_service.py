"""Ethical private-by-default 7-day Battles lifecycle, handicap standings, and settlement."""

from datetime import timedelta
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, user_local_day_bounds, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.gamification.battle_invites import list_challenge_invites, respond_challenge_invite
from app.modules.gamification.battle_metrics import (
    ALLOWED_BATTLE_CATEGORIES,
    compute_member_battle_metrics,
    generate_unique_invite_code,
    parse_battle_category,
    parse_battle_options,
)
from app.modules.gamification.models import (
    Challenge,
    ChallengeInvite,
    ChallengeMember,
    ChallengeResult,
)
from app.modules.gamification.xp_ledger import award_xp_server_side
from app.modules.gamification.xp_rules import VerificationTier
from app.modules.identity.models import User, UserProfile
from app.modules.social.social_helpers import _get_blocked_ids, _get_friend_ids

__all__ = [
    "ALLOWED_BATTLE_CATEGORIES",
    "create_battle",
    "finalize_challenge",
    "get_battle_standings",
    "join_challenge_by_id_or_code",
    "list_challenge_invites",
    "list_visible_challenges",
    "respond_challenge_invite",
]


def create_battle(
    db: Session,
    user: User,
    *,
    title: str,
    category: str,
    challenge_type: str = "friend_battle_7d",
    duration_days: int = 7,
    visibility: str = "private",
    handicap_mode: str = "improvement",
    invitee_user_ids: list[str] | None = None,
    is_template: bool = False,
    allow_legacy_walking: bool = False,
) -> Challenge:
    """Create a category-fair Battle anchored to the creator's local date with optional invites."""
    cat = parse_battle_category(category, allow_legacy_walking=allow_legacy_walking)
    vis, mode = parse_battle_options(visibility, handicap_mode)
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    start, _, _ = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    ch = Challenge(
        creator_user_id=user.id, title=title, category=cat.value, challenge_type=challenge_type,
        start_date=start, end_date=start + timedelta(days=duration_days), is_active=True,
        visibility=vis.value, invite_code=generate_unique_invite_code(db),
        handicap_mode=mode.value, is_template=is_template,
        rules={"handicap_formula": "improvement_v1", "duration_days": duration_days},
    )
    db.add(ch)
    db.flush()
    db.add(ChallengeMember(challenge_id=ch.id, user_id=user.id, score=0.0))

    blocked = _get_blocked_ids(db, user.id)
    for invitee_id in dict.fromkeys(invitee_user_ids or []):
        if invitee_id == user.id or invitee_id in blocked:
            continue
        target = db.get(User, invitee_id)
        if not target or not target.is_active:
            raise VitalAppError(status_code=404, error_code="invitee_not_found", title="Invitee Not Found", detail=f"User {invitee_id} not found.")
        db.add(ChallengeInvite(challenge_id=ch.id, inviter_user_id=user.id, invitee_user_id=invitee_id, status="pending"))

    db.commit()
    db.refresh(ch)
    return ch


def list_visible_challenges(db: Session, user: User) -> list[dict[str, Any]]:
    """Return active challenges visible to `user` without leaking unrelated private Battles."""
    blocked_ids, friend_ids = _get_blocked_ids(db, user.id), _get_friend_ids(db, user.id)
    member_cids = set(db.scalars(select(ChallengeMember.challenge_id).where(ChallengeMember.user_id == user.id)).all())
    invited_cids = set(db.scalars(select(ChallengeInvite.challenge_id).where(ChallengeInvite.invitee_user_id == user.id)).all())

    out: list[dict[str, Any]] = []
    for c in db.scalars(select(Challenge).where(Challenge.is_active.is_(True))).all():
        if c.creator_user_id in blocked_ids and c.id not in member_cids:
            continue
        is_direct = c.creator_user_id == user.id or c.id in member_cids or c.id in invited_cids
        if not (c.is_template or is_direct or c.visibility in {"public", "crew"} or (c.visibility == "friends" and c.creator_user_id in friend_ids)):
            continue
        members = db.scalars(select(ChallengeMember).where(ChallengeMember.challenge_id == c.id).order_by(desc(ChallengeMember.score))).all()
        out.append({
            "id": c.id, "title": c.title, "category": c.category, "challenge_type": c.challenge_type,
            "visibility": c.visibility, "handicap_mode": c.handicap_mode, "is_template": c.is_template,
            "invite_code": c.invite_code if (is_direct or c.is_template or c.visibility != "private") else None,
            "creator_user_id": c.creator_user_id, "start_date": str(c.start_date), "end_date": str(c.end_date),
            "participants": [{"user_id": m.user_id, "score": m.score} for m in members],
        })
    return out


def join_challenge_by_id_or_code(
    db: Session, user: User, *, challenge_id: str | None = None, invite_code: str | None = None
) -> dict[str, Any]:
    """Join an active challenge by ID or invite_code, enforcing private Battle access rules."""
    clean_code = invite_code.strip().upper() if invite_code and invite_code.strip() else None
    ch = db.get(Challenge, challenge_id) if challenge_id else (
        db.scalar(select(Challenge).where(Challenge.invite_code == clean_code)) if clean_code else None
    )
    if not ch or not ch.is_active:
        raise VitalAppError(status_code=404, error_code="challenge_not_found", title="Challenge Not Found", detail="Active challenge not found.")
    if ch.creator_user_id in _get_blocked_ids(db, user.id):
        raise VitalAppError(status_code=403, error_code="challenge_forbidden", title="Battle Unavailable", detail="Cannot join a Battle created by a blocked user.")

    existing_member = db.scalar(select(ChallengeMember).where(ChallengeMember.challenge_id == ch.id, ChallengeMember.user_id == user.id))
    pending_invite = db.scalar(select(ChallengeInvite).where(ChallengeInvite.challenge_id == ch.id, ChallengeInvite.invitee_user_id == user.id))
    code_matches = bool(clean_code and ch.invite_code and clean_code == ch.invite_code.upper())

    if ch.visibility in {"private", "friends"} and not ch.is_template:
        allowed = (
            ch.creator_user_id == user.id or existing_member is not None
            or ch.creator_user_id in _get_friend_ids(db, user.id)
            or (pending_invite is not None and pending_invite.status in {"pending", "accepted"})
            or code_matches
        )
        if not allowed:
            raise VitalAppError(status_code=403, error_code="private_battle_forbidden", title="Private Battle", detail="Joining this private Battle requires an invite, valid invite_code, or accepted friendship.")

    if not existing_member:
        db.add(ChallengeMember(challenge_id=ch.id, user_id=user.id, score=0.0))
    if pending_invite and pending_invite.status == "pending":
        pending_invite.status = "accepted"
        pending_invite.responded_at = utcnow()
    db.commit()
    return {"challenge_id": ch.id, "joined": True, "visibility": ch.visibility, "title": ch.title}


def get_battle_standings(db: Session, user: User, challenge_id: str) -> dict[str, Any]:
    """Return deterministic baseline-handicap Battle standings and honest verification tiers."""
    ch = db.get(Challenge, challenge_id)
    if not ch:
        raise VitalAppError(status_code=404, error_code="challenge_not_found", title="Challenge Not Found", detail="Battle not found.")
    is_member = bool(db.scalar(select(ChallengeMember.id).where(ChallengeMember.challenge_id == ch.id, ChallengeMember.user_id == user.id)))
    is_invited = bool(db.scalar(select(ChallengeInvite.id).where(ChallengeInvite.challenge_id == ch.id, ChallengeInvite.invitee_user_id == user.id)))
    if not ch.is_template:
        if ch.creator_user_id in _get_blocked_ids(db, user.id) and not is_member:
            raise VitalAppError(status_code=403, error_code="challenge_forbidden", title="Battle Unavailable", detail="Cannot view a Battle created by a blocked user.")
        if ch.visibility == "private" and ch.creator_user_id != user.id and not is_member and not is_invited:
            raise VitalAppError(status_code=403, error_code="private_battle_forbidden", title="Private Battle", detail="Not authorized to view this private Battle.")
        if ch.visibility == "friends" and ch.creator_user_id != user.id and not is_member and not is_invited and ch.creator_user_id not in _get_friend_ids(db, user.id):
            raise VitalAppError(status_code=403, error_code="private_battle_forbidden", title="Friends Battle", detail="Not authorized to view this friends-only Battle.")

    members = db.scalars(select(ChallengeMember).where(ChallengeMember.challenge_id == ch.id)).all()
    raw_entries = [compute_member_battle_metrics(db, member_user_id=m.user_id, challenge=ch) for m in members]
    raw_entries.sort(key=lambda e: (-float(e["handicap_score"]), -float(e["current_value"]), str(e["display_name"]).lower(), str(e["user_id"])))
    return {
        "challenge_id": ch.id, "title": ch.title, "category": ch.category, "visibility": ch.visibility,
        "handicap_mode": ch.handicap_mode, "is_active": ch.is_active, "start_date": str(ch.start_date),
        "end_date": str(ch.end_date), "entries": [{"rank": i, **e} for i, e in enumerate(raw_entries, start=1)],
    }


def finalize_challenge(db: Session, user: User, challenge_id: str) -> dict[str, Any]:
    """Idempotently settle a Battle, write ChallengeResult rows, award bounded XP, and return warm summary."""
    ch = db.get(Challenge, challenge_id)
    if not ch:
        raise VitalAppError(status_code=404, error_code="challenge_not_found", title="Challenge Not Found", detail="Battle not found.")
    if ch.creator_user_id != user.id and user.role not in {"admin", "moderator"}:
        raise VitalAppError(status_code=403, error_code="forbidden", title="Forbidden", detail="Only the Battle creator or a moderator can finalize this Battle.")

    summary = f"Great effort in '{ch.title}' ({ch.category})! Every healthy session builds steady Rhythm — celebrate your own progress and take recovery days with pride."
    existing = db.scalars(select(ChallengeResult).where(ChallengeResult.challenge_id == ch.id).order_by(ChallengeResult.final_rank.asc())).all()
    if not ch.is_active and existing:
        return {
            "challenge_id": ch.id, "title": ch.title, "category": ch.category, "is_active": False, "already_finalized": True, "summary": summary,
            "results": [{"user_id": r.user_id, "final_rank": r.final_rank, "final_score": r.final_score, "recorded_at": format_utc_iso(r.recorded_at)} for r in existing],
            "xp_awards": {r.user_id: {"awarded": False, "reason": "already_finalized", "xp_amount": 0} for r in existing},
        }

    standings = get_battle_standings(db, user, ch.id)
    ch.is_active = False
    db.flush()
    now, results_out, xp_awards = utcnow(), [], {}
    for entry in standings["entries"]:
        uid, final_score = str(entry["user_id"]), float(entry["handicap_score"])
        if (mem := db.scalar(select(ChallengeMember).where(ChallengeMember.challenge_id == ch.id, ChallengeMember.user_id == uid))) is not None:
            mem.score = final_score
        res_row = ChallengeResult(challenge_id=ch.id, user_id=uid, final_rank=int(entry["rank"]), final_score=final_score, recorded_at=now)
        db.add(res_row)
        results_out.append({"user_id": uid, "final_rank": res_row.final_rank, "final_score": res_row.final_score, "verification_tier": entry["verification_tier"], "recorded_at": format_utc_iso(now)})
        if float(entry["current_value"]) > 0:
            t_val = str(entry["verification_tier"])
            xp_tier = VerificationTier.T2_CAMERA_ATTESTED if t_val in {"camera_verified", "pose_verified"} else (VerificationTier.T1_SENSOR if t_val == "sensor_verified" else VerificationTier.T0_SELF_REPORT)
            xp_awards[uid] = award_xp_server_side(db, user_id=uid, activity_code="weekly_challenge", source_event_key=f"weekly_challenge:{ch.id}:{uid}", verification_tier=xp_tier, commit=False)
        else:
            xp_awards[uid] = {"awarded": False, "reason": "no_battle_activity", "xp_amount": 0}

    emit_event(db, event_type="BATTLE_FINALIZED", aggregate_type="challenge", aggregate_id=ch.id, payload={"challenge_id": ch.id, "participants": len(results_out)})
    db.commit()
    return {"challenge_id": ch.id, "title": ch.title, "category": ch.category, "is_active": False, "already_finalized": False, "summary": summary, "results": results_out, "xp_awards": xp_awards}
