"""Social v2, Crews, Challenge Invites, and Moderation Appeals sections for DPDP export."""

from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.modules.gamification.models import (
    Challenge,
    ChallengeInvite,
    ChallengeMember,
    ChallengeResult,
)
from app.modules.social.models import Follow, Post, Report
from app.modules.social.models_v2 import (
    CrewSprintScore,
    InboxMessageReaction,
    ModerationAppeal,
    SocialInvite,
    StoryView,
    UserMute,
)


def build_social_export_sections(db: Session, user_id: str) -> dict[str, Any]:
    """Serialize Social v1/v2, Crew Sprint, Challenge Invite, and Moderation sections."""
    posts = db.scalars(select(Post).where(Post.user_id == user_id)).all()
    following = db.scalars(select(Follow).where(Follow.follower_id == user_id)).all()
    followers = db.scalars(select(Follow).where(Follow.followee_id == user_id)).all()
    mutes = db.scalars(select(UserMute).where(UserMute.muter_user_id == user_id)).all()
    story_views = db.scalars(
        select(StoryView).where(StoryView.viewer_user_id == user_id)
    ).all()
    msg_reactions = db.scalars(
        select(InboxMessageReaction).where(InboxMessageReaction.user_id == user_id)
    ).all()
    sprint_scores = db.scalars(
        select(CrewSprintScore).where(CrewSprintScore.user_id == user_id)
    ).all()
    challenge_invites = db.scalars(
        select(ChallengeInvite).where(
            or_(
                ChallengeInvite.inviter_user_id == user_id,
                ChallengeInvite.invitee_user_id == user_id,
            )
        )
    ).all()
    challenge_members = db.execute(
        select(ChallengeMember, Challenge)
        .join(Challenge, Challenge.id == ChallengeMember.challenge_id)
        .where(ChallengeMember.user_id == user_id)
    ).all()
    challenge_results = db.scalars(
        select(ChallengeResult).where(ChallengeResult.user_id == user_id)
    ).all()
    appeals = db.scalars(
        select(ModerationAppeal).where(ModerationAppeal.appellant_user_id == user_id)
    ).all()
    social_invites = db.scalars(
        select(SocialInvite).where(SocialInvite.creator_user_id == user_id)
    ).all()
    reports = db.scalars(select(Report).where(Report.reporter_user_id == user_id)).all()

    return {
        "social_posts": [
            {
                "id": p.id,
                "post_type": p.post_type,
                "caption": p.caption,
                "visibility": p.visibility,
                "macros_visible": p.macros_visible,
                "blur_preview": p.blur_preview,
                "is_sample": p.is_sample,
                "wellbeing_score": p.wellbeing_score,
                "created_at": format_utc_iso(p.created_at),
                "updated_at": format_utc_iso(p.updated_at),
            }
            for p in posts
        ],
        "social_follows": {
            "following_user_ids": [f.followee_id for f in following],
            "follower_user_ids": [f.follower_id for f in followers],
            "following_details": [
                {
                    "followee_id": f.followee_id,
                    "status": f.status,
                    "created_at": format_utc_iso(f.created_at),
                }
                for f in following
            ],
            "follower_details": [
                {
                    "follower_id": f.follower_id,
                    "status": f.status,
                    "created_at": format_utc_iso(f.created_at),
                }
                for f in followers
            ],
        },
        "user_mutes": [
            {
                "id": m.id,
                "muted_user_id": m.muted_user_id,
                "created_at": format_utc_iso(m.created_at),
            }
            for m in mutes
        ],
        "story_views": [
            {
                "id": sv.id,
                "story_id": sv.story_id,
                "viewed_at": format_utc_iso(sv.viewed_at),
            }
            for sv in story_views
        ],
        "inbox_message_reactions": [
            {
                "id": mr.id,
                "message_id": mr.message_id,
                "reaction": mr.reaction,
                "created_at": format_utc_iso(mr.created_at),
            }
            for mr in msg_reactions
        ],
        "crew_sprint_scores": [
            {
                "id": cs.id,
                "sprint_id": cs.sprint_id,
                "points": cs.points,
                "healthy_days": cs.healthy_days,
                "updated_at": format_utc_iso(cs.updated_at),
            }
            for cs in sprint_scores
        ],
        "challenge_invites": [
            {
                "id": ci.id,
                "challenge_id": ci.challenge_id,
                "inviter_user_id": ci.inviter_user_id,
                "invitee_user_id": ci.invitee_user_id,
                "status": ci.status,
                "created_at": format_utc_iso(ci.created_at),
                "responded_at": format_utc_iso(ci.responded_at),
            }
            for ci in challenge_invites
        ],
        "challenge_memberships": [
            {
                "id": cm.id,
                "challenge_id": ch.id,
                "title": ch.title,
                "category": ch.category,
                "visibility": ch.visibility,
                "handicap_mode": ch.handicap_mode,
                "score": cm.score,
                "joined_at": format_utc_iso(cm.joined_at),
            }
            for cm, ch in challenge_members
        ],
        "challenge_results": [
            {
                "id": cr.id,
                "challenge_id": cr.challenge_id,
                "final_rank": cr.final_rank,
                "final_score": cr.final_score,
                "recorded_at": format_utc_iso(cr.recorded_at),
            }
            for cr in challenge_results
        ],
        "moderation_appeals": [
            {
                "id": ma.id,
                "report_id": ma.report_id,
                "target_type": ma.target_type,
                "target_id": ma.target_id,
                "reason": ma.reason,
                "status": ma.status,
                "resolution_note": ma.resolution_note,
                "sla_due_at": format_utc_iso(ma.sla_due_at),
                "created_at": format_utc_iso(ma.created_at),
                "resolved_at": format_utc_iso(ma.resolved_at),
            }
            for ma in appeals
        ],
        "social_invites": [
            {
                "id": si.id,
                "invite_type": si.invite_type,
                "target_id": si.target_id,
                "code": si.code,
                "max_uses": si.max_uses,
                "uses_count": si.uses_count,
                "expires_at": format_utc_iso(si.expires_at),
                "created_at": format_utc_iso(si.created_at),
            }
            for si in social_invites
        ],
        "social_reports": [
            {
                "id": r.id,
                "target_type": r.target_type,
                "target_id": r.target_id,
                "reason": r.reason,
                "status": r.status,
                "priority_tier": r.priority_tier,
                "resolution_action": r.resolution_action,
                "resolution_note": r.resolution_note,
                "sla_due_at": format_utc_iso(r.sla_due_at),
                "resolved_at": format_utc_iso(r.resolved_at),
                "created_at": format_utc_iso(r.created_at),
            }
            for r in reports
        ],
    }
