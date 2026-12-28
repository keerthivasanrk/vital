"""Social v1/v2, Crews, Challenge Invites, and Moderation erasure helpers for DPDP deletion."""

from sqlalchemy import delete, or_, select, update
from sqlalchemy.orm import Session

from app.core.storage import storage
from app.modules.gamification.models import Challenge, ChallengeInvite, ChallengeMember
from app.modules.social.models import (
    Comment,
    CommunityMember,
    Follow,
    Friendship,
    InboxMessage,
    InboxParticipant,
    Post,
    Reaction,
    Report,
    SavedPost,
    Story,
    UserBlock,
)
from app.modules.social.models_v2 import (
    CrewSprintScore,
    InboxMessageReaction,
    ModerationAppeal,
    SocialInvite,
    StoryView,
    UserMute,
)


def erase_social_and_gamification_v2_data(db: Session, user_id: str) -> None:
    """Cascade-erase user social rows, Phase 6 social/invite rows, and nullify moderator links."""
    for post in db.scalars(select(Post).where(Post.user_id == user_id)).all():
        for media in post.media:
            storage.delete_object(bucket=media.storage_bucket, key=media.storage_key)
        db.delete(post)
    db.flush()

    owned_story_ids = db.scalars(select(Story.id).where(Story.user_id == user_id)).all()
    if owned_story_ids:
        db.execute(delete(StoryView).where(StoryView.story_id.in_(owned_story_ids)))
    db.execute(delete(StoryView).where(StoryView.viewer_user_id == user_id))

    owned_msg_ids = db.scalars(
        select(InboxMessage.id).where(InboxMessage.sender_user_id == user_id)
    ).all()
    if owned_msg_ids:
        db.execute(
            delete(InboxMessageReaction).where(InboxMessageReaction.message_id.in_(owned_msg_ids))
        )
    db.execute(delete(InboxMessageReaction).where(InboxMessageReaction.user_id == user_id))
    db.execute(delete(InboxMessage).where(InboxMessage.sender_user_id == user_id))

    db.execute(
        delete(Friendship).where(
            or_(Friendship.requester_id == user_id, Friendship.addressee_id == user_id)
        )
    )
    db.execute(
        delete(Follow).where(
            or_(Follow.follower_id == user_id, Follow.followee_id == user_id)
        )
    )
    db.execute(
        delete(UserBlock).where(
            or_(UserBlock.blocker_user_id == user_id, UserBlock.blocked_user_id == user_id)
        )
    )
    db.execute(
        delete(UserMute).where(
            or_(UserMute.muter_user_id == user_id, UserMute.muted_user_id == user_id)
        )
    )
    db.execute(
        delete(ChallengeInvite).where(
            or_(
                ChallengeInvite.inviter_user_id == user_id,
                ChallengeInvite.invitee_user_id == user_id,
            )
        )
    )

    db.execute(delete(ModerationAppeal).where(ModerationAppeal.appellant_user_id == user_id))
    db.execute(
        update(ModerationAppeal)
        .where(ModerationAppeal.reviewer_user_id == user_id)
        .values(reviewer_user_id=None)
    )
    db.execute(
        update(Report)
        .where(Report.moderator_user_id == user_id)
        .values(moderator_user_id=None)
    )
    db.execute(
        update(Report)
        .where(Report.reporter_user_id == user_id)
        .values(reporter_user_id="deleted_user")
    )
    for ch in db.scalars(select(Challenge).where(Challenge.creator_user_id == user_id)).all():
        has_other_members = db.scalar(
            select(ChallengeMember.id).where(ChallengeMember.challenge_id == ch.id).limit(1)
        )
        if has_other_members is None:
            db.delete(ch)
        else:
            ch.creator_user_id = "deleted_user"
    db.execute(delete(SocialInvite).where(SocialInvite.creator_user_id == user_id))

    for model in (
        CrewSprintScore,
        Comment,
        Reaction,
        SavedPost,
        Story,
        CommunityMember,
        InboxParticipant,
    ):
        db.execute(delete(model).where(model.user_id == user_id))
