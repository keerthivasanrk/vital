"""Service layer for Pulse social feed, Clips, stories, Chasers/Chasing, Inbox, communities, and moderation."""

from datetime import timedelta
from fastapi import HTTPException
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.outbox import emit_event
from app.modules.fitness.models import PersonalRecord
from app.modules.gamification.models import Achievement, UserAchievement, UserXpBalance
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.social.models import (
    Comment,
    Community,
    CommunityMember,
    Follow,
    Friendship,
    InboxConversation,
    InboxMessage,
    InboxParticipant,
    Post,
    Reaction,
    Report,
    SavedPost,
    Story,
    UserBlock,
)


def seed_communities(db: Session) -> None:
    if db.scalar(select(Community.id).limit(1)):
        return
    defaults = [
        Community(name="India Calisthenics Club", category="calisthenics", description="Skill progressions, pull-ups, and bodyweight mastery."),
        Community(name="Morning Runners India", category="running", description="5K/10K consistency and daily walking milestones."),
        Community(name="Healthy Desi Meals", category="nutrition", description="High-protein Indian home meals and macro swaps."),
        Community(name="College Fitness League", category="college", description="Campus workouts, dorm nutrition, and 7-day battles."),
    ]
    db.add_all(defaults)
    db.commit()


def _get_friend_ids(db: Session, user_id: str) -> set[str]:
    rows = db.scalars(
        select(Friendship).where(
            Friendship.status == "accepted",
            or_(Friendship.requester_id == user_id, Friendship.addressee_id == user_id),
        )
    ).all()
    ids: set[str] = set()
    for r in rows:
        ids.add(r.addressee_id if r.requester_id == user_id else r.requester_id)
    return ids


def _get_chasing_ids(db: Session, user_id: str) -> set[str]:
    return {
        f.followee_id
        for f in db.scalars(select(Follow).where(Follow.follower_id == user_id)).all()
    }


def _get_blocked_ids(db: Session, user_id: str) -> set[str]:
    rows = db.scalars(
        select(UserBlock).where(
            or_(UserBlock.blocker_user_id == user_id, UserBlock.blocked_user_id == user_id)
        )
    ).all()
    blocked: set[str] = set()
    for r in rows:
        blocked.add(r.blocked_user_id if r.blocker_user_id == user_id else r.blocker_user_id)
    return blocked


def create_post(
    db: Session,
    user: User,
    *,
    post_type: str,
    caption: str,
    visibility: str = "friends",
    community_id: str | None = None,
    achievement_card: dict | None = None,
    clip_metadata: dict | None = None,
) -> Post:
    post = Post(
        user_id=user.id,
        post_type=post_type,
        caption=caption,
        visibility=visibility,
        community_id=community_id,
        achievement_card=achievement_card,
        clip_metadata=clip_metadata,
    )
    db.add(post)
    db.flush()
    emit_event(
        db,
        event_type="POST_CREATED",
        aggregate_type="post",
        aggregate_id=post.id,
        payload={"user_id": user.id, "post_type": post_type, "visibility": visibility},
    )
    db.commit()
    db.refresh(post)
    return post


def get_feed(
    db: Session,
    user: User,
    *,
    tab: str = "for_you",
    limit: int = 30,
    offset: int = 0,
) -> list[dict]:
    seed_communities(db)
    friend_ids = _get_friend_ids(db, user.id)
    chasing_ids = _get_chasing_ids(db, user.id)
    blocked_ids = _get_blocked_ids(db, user.id)
    saved_ids = {
        s.post_id
        for s in db.scalars(select(SavedPost).where(SavedPost.user_id == user.id)).all()
    }
    my_comm_ids = {
        m.community_id
        for m in db.scalars(select(CommunityMember).where(CommunityMember.user_id == user.id)).all()
    }

    posts = db.scalars(
        select(Post).where(Post.is_hidden.is_(False)).order_by(desc(Post.created_at)).limit(150)
    ).all()

    visible_posts = []
    for p in posts:
        if p.user_id in blocked_ids:
            continue
        if tab == "clips" and p.post_type != "clip":
            continue
        if tab == "following" and p.user_id not in (chasing_ids | friend_ids | {user.id}):
            continue

        if p.user_id == user.id:
            allowed = True
        elif p.visibility == "public":
            allowed = True
        elif p.visibility == "friends" and (p.user_id in friend_ids or p.user_id in chasing_ids):
            allowed = True
        else:
            allowed = False
        if not allowed:
            continue

        relevance = 0
        if p.user_id in friend_ids:
            relevance += 3
        if p.user_id in chasing_ids:
            relevance += 2
        if p.community_id and p.community_id in my_comm_ids:
            relevance += 2
        if p.achievement_card:
            relevance += 2

        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == p.user_id))
        reactions_count = db.scalar(select(func.count(Reaction.id)).where(Reaction.post_id == p.id)) or 0
        comments_count = db.scalar(select(func.count(Comment.id)).where(Comment.post_id == p.id)) or 0
        user_reacted = db.scalar(
            select(Reaction.reaction_type).where(Reaction.post_id == p.id, Reaction.user_id == user.id)
        )

        visible_posts.append(
            (
                relevance,
                p.created_at,
                {
                    "id": p.id,
                    "user_id": p.user_id,
                    "author_name": prof.display_name if prof else "VITAL Member",
                    "author_username": prof.username if prof else None,
                    "post_type": p.post_type,
                    "caption": p.caption,
                    "visibility": p.visibility,
                    "community_id": p.community_id,
                    "achievement_card": p.achievement_card,
                    "clip_metadata": p.clip_metadata,
                    "reactions_count": reactions_count,
                    "comments_count": comments_count,
                    "user_reaction": user_reacted,
                    "is_saved": p.id in saved_ids,
                    "created_at": p.created_at,
                },
            )
        )

    visible_posts.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [item[2] for item in visible_posts[offset : offset + limit]]


def create_story(
    db: Session, user: User, *, title: str, card_payload: dict, visibility: str = "friends"
) -> Story:
    story = Story(
        user_id=user.id,
        title=title,
        card_payload=card_payload,
        visibility=visibility,
        expires_at=utcnow() + timedelta(hours=24),
    )
    db.add(story)
    db.commit()
    db.refresh(story)
    return story


def react_to_post(db: Session, user: User, post_id: str, reaction_type: str) -> dict:
    post = db.get(Post, post_id)
    if not post or post.is_hidden:
        raise HTTPException(status_code=404, detail="Post not found")
    existing = db.scalar(
        select(Reaction).where(Reaction.post_id == post_id, Reaction.user_id == user.id)
    )
    if existing:
        existing.reaction_type = reaction_type
    else:
        db.add(Reaction(post_id=post_id, user_id=user.id, reaction_type=reaction_type))
    db.commit()
    return {"post_id": post_id, "reaction_type": reaction_type}


def comment_on_post(db: Session, user: User, post_id: str, content: str) -> Comment:
    post = db.get(Post, post_id)
    if not post or post.is_hidden:
        raise HTTPException(status_code=404, detail="Post not found")
    comment = Comment(post_id=post_id, user_id=user.id, content=content)
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment


def list_post_comments(db: Session, post_id: str) -> list[dict]:
    rows = db.scalars(
        select(Comment).where(Comment.post_id == post_id).order_by(Comment.created_at.asc())
    ).all()
    out = []
    for c in rows:
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == c.user_id))
        out.append(
            {
                "id": c.id,
                "user_id": c.user_id,
                "author_name": prof.display_name if prof else "VITAL Member",
                "content": c.content,
                "created_at": c.created_at,
            }
        )
    return out


def toggle_save_post(db: Session, user: User, post_id: str) -> dict:
    existing = db.scalar(
        select(SavedPost).where(SavedPost.user_id == user.id, SavedPost.post_id == post_id)
    )
    if existing:
        db.delete(existing)
        db.commit()
        return {"post_id": post_id, "saved": False}
    db.add(SavedPost(user_id=user.id, post_id=post_id))
    db.commit()
    return {"post_id": post_id, "saved": True}


def follow_user(db: Session, user: User, target_user_id: str) -> dict:
    if target_user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot chase yourself")
    target = db.get(User, target_user_id)
    if not target or not target.is_active:
        raise HTTPException(status_code=404, detail="User not found")
    existing = db.scalar(
        select(Follow).where(Follow.follower_id == user.id, Follow.followee_id == target_user_id)
    )
    if not existing:
        db.add(Follow(follower_id=user.id, followee_id=target_user_id))
        db.commit()
    return {"target_user_id": target_user_id, "chasing": True}


def unfollow_user(db: Session, user: User, target_user_id: str) -> dict:
    existing = db.scalar(
        select(Follow).where(Follow.follower_id == user.id, Follow.followee_id == target_user_id)
    )
    if existing:
        db.delete(existing)
        db.commit()
    return {"target_user_id": target_user_id, "chasing": False}


def get_social_user_profile(db: Session, viewer: User, target_user_id: str) -> dict:
    target = db.get(User, target_user_id)
    if not target or not target.is_active or target.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Profile not found")

    prof = db.scalar(select(UserProfile).where(UserProfile.user_id == target_user_id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == target_user_id))
    xp_bal = db.get(UserXpBalance, target_user_id)

    chasers_count = db.scalar(select(func.count(Follow.id)).where(Follow.followee_id == target_user_id)) or 0
    chasing_count = db.scalar(select(func.count(Follow.id)).where(Follow.follower_id == target_user_id)) or 0
    is_chasing = bool(
        db.scalar(
            select(Follow.id).where(Follow.follower_id == viewer.id, Follow.followee_id == target_user_id)
        )
    )

    is_private = bool(settings.is_private_account) if settings else False
    can_view_content = (viewer.id == target_user_id) or (not is_private) or is_chasing

    posts = []
    if can_view_content:
        p_rows = db.scalars(
            select(Post)
            .where(Post.user_id == target_user_id, Post.is_hidden.is_(False))
            .order_by(desc(Post.created_at))
            .limit(30)
        ).all()
        for p in p_rows:
            if p.user_id != viewer.id and p.visibility == "private":
                continue
            posts.append(
                {
                    "id": p.id,
                    "post_type": p.post_type,
                    "caption": p.caption,
                    "visibility": p.visibility,
                    "achievement_card": p.achievement_card,
                    "created_at": p.created_at,
                }
            )

    unlocked_rows = db.execute(
        select(Achievement)
        .join(UserAchievement, Achievement.id == UserAchievement.achievement_id)
        .where(UserAchievement.user_id == target_user_id)
    ).scalars().all()

    prs = db.scalars(
        select(PersonalRecord)
        .where(PersonalRecord.user_id == target_user_id)
        .order_by(desc(PersonalRecord.achieved_at))
        .limit(10)
    ).all()

    # Never expose body measurements or nutrition calories on public/social profile
    return {
        "user_id": target_user_id,
        "display_name": prof.display_name if prof else "VITAL Athlete",
        "username": prof.username if prof else None,
        "bio": prof.bio if prof else None,
        "location_city": prof.location_city if prof else None,
        "fitness_interests": prof.fitness_interests if prof else [],
        "profile_theme": prof.profile_theme if prof else "vital_lime",
        "is_private_account": is_private,
        "chasers_count": chasers_count,
        "chasing_count": chasing_count,
        "is_chasing": is_chasing,
        "level": xp_bal.level if xp_bal else 1,
        "rank_title": xp_bal.title if xp_bal else "Beginner",
        "total_xp": xp_bal.total_xp if xp_bal else 0,
        "achievements": [
            {"code": a.code, "name": a.name, "description": a.description, "category": a.category}
            for a in unlocked_rows
        ],
        "personal_records": [
            {"exercise_name": r.exercise_name, "value": r.value, "record_type": r.record_type}
            for r in prs
        ],
        "posts": posts,
    }


def list_chasers_or_chasing(db: Session, viewer: User, target_user_id: str, kind: str) -> list[dict]:
    my_chasing = _get_chasing_ids(db, viewer.id)
    if kind == "chasers":
        user_ids = [
            f.follower_id
            for f in db.scalars(select(Follow).where(Follow.followee_id == target_user_id)).all()
        ]
    else:
        user_ids = [
            f.followee_id
            for f in db.scalars(select(Follow).where(Follow.follower_id == target_user_id)).all()
        ]
    out = []
    for uid in user_ids:
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == uid))
        bal = db.get(UserXpBalance, uid)
        out.append(
            {
                "user_id": uid,
                "display_name": prof.display_name if prof else "VITAL Member",
                "username": prof.username if prof else None,
                "level": bal.level if bal else 1,
                "is_chasing": uid in my_chasing,
            }
        )
    return out


def discover_users(db: Session, viewer: User, query: str = "") -> list[dict]:
    blocked = _get_blocked_ids(db, viewer.id)
    chasing = _get_chasing_ids(db, viewer.id)
    stmt = select(UserProfile).join(User, UserProfile.user_id == User.id).where(
        User.is_active.is_(True), User.deleted_at.is_(None), User.id != viewer.id
    )
    if query.strip():
        q = f"%{query.strip().lower()}%"
        stmt = stmt.where(or_(UserProfile.display_name.ilike(q), UserProfile.username.ilike(q)))
    profiles = db.scalars(stmt.limit(25)).all()
    out = []
    for p in profiles:
        if p.user_id in blocked:
            continue
        bal = db.get(UserXpBalance, p.user_id)
        out.append(
            {
                "user_id": p.user_id,
                "display_name": p.display_name,
                "username": p.username,
                "bio": p.bio,
                "level": bal.level if bal else 1,
                "rank_title": bal.title if bal else "Beginner",
                "is_chasing": p.user_id in chasing,
            }
        )
    return out


def block_user(db: Session, user: User, target_user_id: str) -> dict:
    if target_user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot block yourself")
    existing = db.scalar(
        select(UserBlock).where(
            UserBlock.blocker_user_id == user.id, UserBlock.blocked_user_id == target_user_id
        )
    )
    if not existing:
        db.add(UserBlock(blocker_user_id=user.id, blocked_user_id=target_user_id))
        # Also remove follow links
        for f in db.scalars(
            select(Follow).where(
                or_(
                    (Follow.follower_id == user.id) & (Follow.followee_id == target_user_id),
                    (Follow.follower_id == target_user_id) & (Follow.followee_id == user.id),
                )
            )
        ).all():
            db.delete(f)
        db.commit()
    return {"blocked_user_id": target_user_id, "blocked": True}


def create_or_get_conversation(
    db: Session, user: User, *, participant_user_ids: list[str], title: str | None = None
) -> dict:
    clean_ids = sorted({uid for uid in participant_user_ids if uid != user.id})
    if not clean_ids:
        raise HTTPException(status_code=400, detail="At least one recipient is required")
    blocked = _get_blocked_ids(db, user.id)
    if any(uid in blocked for uid in clean_ids):
        raise HTTPException(status_code=403, detail="Cannot message a blocked user")

    is_group = len(clean_ids) > 1 or bool(title)
    if not is_group:
        other_id = clean_ids[0]
        # Reuse existing 1-to-1 conversation if one exists
        my_convs = db.scalars(
            select(InboxParticipant.conversation_id).where(InboxParticipant.user_id == user.id)
        ).all()
        for cid in my_convs:
            conv = db.get(InboxConversation, cid)
            if conv and not conv.is_group:
                parts = db.scalars(
                    select(InboxParticipant).where(InboxParticipant.conversation_id == cid)
                ).all()
                if {p.user_id for p in parts} == {user.id, other_id}:
                    return {"id": conv.id, "is_group": False, "title": conv.title}

    conv = InboxConversation(title=title, is_group=is_group, created_by_user_id=user.id)
    db.add(conv)
    db.flush()
    db.add(InboxParticipant(conversation_id=conv.id, user_id=user.id, status="accepted"))
    for uid in clean_ids:
        db.add(InboxParticipant(conversation_id=conv.id, user_id=uid, status="accepted"))
    db.commit()
    return {"id": conv.id, "is_group": conv.is_group, "title": conv.title}


def list_conversations(db: Session, user: User) -> list[dict]:
    part_rows = db.scalars(
        select(InboxParticipant).where(InboxParticipant.user_id == user.id)
    ).all()
    out = []
    for pr in part_rows:
        conv = db.get(InboxConversation, pr.conversation_id)
        if not conv:
            continue
        other_parts = db.scalars(
            select(InboxParticipant).where(
                InboxParticipant.conversation_id == conv.id,
                InboxParticipant.user_id != user.id,
            )
        ).all()
        peer_names = []
        for op in other_parts:
            prof = db.scalar(select(UserProfile).where(UserProfile.user_id == op.user_id))
            peer_names.append(prof.display_name if prof else "VITAL Athlete")

        last_msg = db.scalar(
            select(InboxMessage)
            .where(InboxMessage.conversation_id == conv.id)
            .order_by(desc(InboxMessage.created_at))
        )
        out.append(
            {
                "id": conv.id,
                "title": conv.title or ", ".join(peer_names) or "Direct Message",
                "is_group": conv.is_group,
                "status": pr.status,
                "last_message": last_msg.content if last_msg else None,
                "last_message_type": last_msg.message_type if last_msg else None,
                "updated_at": last_msg.created_at if last_msg else conv.created_at,
            }
        )
    out.sort(key=lambda c: c["updated_at"], reverse=True)
    return out


def list_messages(db: Session, user: User, conv_id: str) -> list[dict]:
    part = db.scalar(
        select(InboxParticipant).where(
            InboxParticipant.conversation_id == conv_id, InboxParticipant.user_id == user.id
        )
    )
    if not part:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")
    rows = db.scalars(
        select(InboxMessage)
        .where(InboxMessage.conversation_id == conv_id)
        .order_by(InboxMessage.created_at.asc())
    ).all()
    out = []
    for m in rows:
        prof = db.scalar(select(UserProfile).where(UserProfile.user_id == m.sender_user_id))
        out.append(
            {
                "id": m.id,
                "sender_user_id": m.sender_user_id,
                "sender_name": prof.display_name if prof else "VITAL Member",
                "message_type": m.message_type,
                "content": m.content,
                "attachment": m.attachment,
                "created_at": m.created_at,
            }
        )
    return out


def send_message(
    db: Session,
    user: User,
    conv_id: str,
    *,
    message_type: str = "text",
    content: str = "",
    attachment: dict | None = None,
) -> dict:
    part = db.scalar(
        select(InboxParticipant).where(
            InboxParticipant.conversation_id == conv_id, InboxParticipant.user_id == user.id
        )
    )
    if not part:
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")
    msg = InboxMessage(
        conversation_id=conv_id,
        sender_user_id=user.id,
        message_type=message_type,
        content=content,
        attachment=attachment,
    )
    db.add(msg)
    conv = db.get(InboxConversation, conv_id)
    if conv:
        conv.updated_at = utcnow()
    db.commit()
    db.refresh(msg)
    return {
        "id": msg.id,
        "conversation_id": conv_id,
        "sender_user_id": user.id,
        "message_type": msg.message_type,
        "content": msg.content,
        "attachment": msg.attachment,
        "created_at": msg.created_at,
    }


def request_or_accept_friendship(db: Session, user: User, target_user_id: str, action: str) -> dict:
    if target_user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot friend yourself")
    if action == "request":
        existing = db.scalar(
            select(Friendship).where(
                or_(
                    (Friendship.requester_id == user.id) & (Friendship.addressee_id == target_user_id),
                    (Friendship.requester_id == target_user_id) & (Friendship.addressee_id == user.id),
                )
            )
        )
        if existing:
            return {"id": existing.id, "status": existing.status}
        fr = Friendship(requester_id=user.id, addressee_id=target_user_id, status="pending")
        db.add(fr)
        db.flush()
        emit_event(
            db,
            event_type="FRIEND_REQUESTED",
            aggregate_type="friendship",
            aggregate_id=fr.id,
            payload={"requester_id": user.id, "addressee_id": target_user_id},
        )
        db.commit()
        return {"id": fr.id, "status": fr.status}

    if action == "accept":
        fr = db.scalar(
            select(Friendship).where(
                Friendship.requester_id == target_user_id,
                Friendship.addressee_id == user.id,
            )
        )
        if not fr:
            raise HTTPException(status_code=404, detail="Pending friend request not found")
        fr.status = "accepted"
        db.commit()
        return {"id": fr.id, "status": fr.status}

    raise HTTPException(status_code=400, detail="Unsupported friendship action")


def create_report(db: Session, user: User, *, target_type: str, target_id: str, reason: str) -> Report:
    rep = Report(
        reporter_user_id=user.id,
        target_type=target_type,
        target_id=target_id,
        reason=reason,
    )
    db.add(rep)
    db.commit()
    db.refresh(rep)
    return rep
