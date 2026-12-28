"""Idempotent cold-start seeding for @vital_team official samples, crews, story, and battle templates."""

import secrets
from datetime import timedelta
from typing import Any, Final

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.security import hash_password
from app.modules.gamification.models import Challenge
from app.modules.identity.models import User, UserProfile, UserSettings
from app.modules.social.invites_service import accept_social_invite, create_social_invite
from app.modules.social.models import Community, Post, Story

__all__ = [
    "accept_social_invite",
    "create_social_invite",
    "ensure_cold_start_seeded",
    "seed_communities",
]

_DEFAULT_COMMUNITIES: Final[tuple[tuple[str, str, str, str], ...]] = (
    ("India Calisthenics Club", "calisthenics", "Skill progressions, pull-ups, and bodyweight mastery.", "CALI-CLUB"),
    ("Morning Runners India", "running", "5K/10K consistency and daily walking milestones.", "RUN-INDIA"),
    ("Healthy Desi Meals", "nutrition", "High-protein Indian home meals and macro swaps.", "DESI-FUEL"),
    ("College Fitness League", "college", "Campus workouts, dorm nutrition, and 7-day battles.", "CAMPUS-FIT"),
)


def seed_communities(db: Session) -> None:
    """Idempotently seed official Communities/Crews with invite codes."""
    existing = {c.name: c for c in db.scalars(select(Community)).all()}
    dirty = False
    for name, category, desc_text, code in _DEFAULT_COMMUNITIES:
        row = existing.get(name)
        if row is None:
            db.add(
                Community(
                    name=name,
                    category=category,
                    description=desc_text,
                    invite_code=code,
                    is_official=True,
                )
            )
            dirty = True
        elif not row.invite_code or not row.is_official:
            row.invite_code = row.invite_code or code
            row.is_official = True
            dirty = True
    if dirty:
        db.commit()


def _get_or_create_official_team_user(db: Session) -> tuple[User, bool]:
    prof = db.scalar(select(UserProfile).where(UserProfile.username == "vital_team"))
    if prof is not None:
        user = db.get(User, prof.user_id)
        if user is not None:
            return user, False
    team_user = User(
        email="vital_team@official.vital.local",
        password_hash=hash_password(secrets.token_urlsafe(24)),
        role="official",
        is_active=True,
        is_adult_verified=True,
        onboarding_stage=13,
        onboarding_completed=True,
    )
    db.add(team_user)
    db.flush()
    db.add(
        UserProfile(
            user_id=team_user.id,
            display_name="VITAL Team",
            username="vital_team",
            bio="Official VITAL guides, calm habits, and starter reflections.",
            fitness_interests=["calisthenics", "walking", "balanced_meals"],
            profile_theme="vital_lime",
        )
    )
    db.add(
        UserSettings(
            user_id=team_user.id,
            default_post_visibility="public",
            allow_friend_requests=False,
            show_on_leaderboards=False,
            is_private_account=False,
            allow_messages_from="none",
        )
    )
    return team_user, True


def ensure_cold_start_seeded(db: Session) -> dict[str, Any]:
    """Idempotently seed @vital_team official samples, crews, story, and challenge templates."""
    seed_communities(db)
    team_user, created_user = _get_or_create_official_team_user(db)
    dirty = created_user

    sample_count = (
        db.scalar(
            select(func.count(Post.id)).where(Post.user_id == team_user.id, Post.is_sample.is_(True))
        )
        or 0
    )
    if sample_count == 0:
        db.add_all(
            [
                Post(
                    user_id=team_user.id,
                    post_type="flex",
                    caption="Sample Reflection: 15 minutes of mobility or a calm walk still builds Rhythm.",
                    visibility="public",
                    is_sample=True,
                    wellbeing_score=1.0,
                    achievement_card={"title": "Official Guide", "badge": "Sample", "metric": "15 MIN RHYTHM"},
                ),
                Post(
                    user_id=team_user.id,
                    post_type="meal",
                    caption="Sample Balanced Thali: Dal, sabzi, curd, and roti for steady energy without macro pressure.",
                    visibility="public",
                    macros_visible=False,
                    is_sample=True,
                    wellbeing_score=1.0,
                ),
                Post(
                    user_id=team_user.id,
                    post_type="clip",
                    caption="Sample Clip: Wall-to-incline push-up progression at your own pace.",
                    visibility="public",
                    is_sample=True,
                    wellbeing_score=1.0,
                    clip_metadata={"duration_sec": 20, "category": "calisthenics", "is_sample": True},
                ),
            ]
        )
        dirty = True

    active_story = db.scalar(
        select(Story.id).where(Story.user_id == team_user.id, Story.expires_at > utcnow()).limit(1)
    )
    if active_story is None:
        db.add(
            Story(
                user_id=team_user.id,
                title="Welcome to Pulse — Calm Community Guide",
                card_payload={"is_sample": True, "badge": "Official Guide", "stickers": ["Rhythm", "Kindness First"]},
                visibility="public",
                expires_at=utcnow() + timedelta(hours=24),
            )
        )
        dirty = True

    tmpl_count = db.scalar(select(func.count(Challenge.id)).where(Challenge.is_template.is_(True))) or 0
    if tmpl_count == 0:
        today = utcnow().date()
        db.add_all(
            [
                Challenge(
                    creator_user_id=team_user.id,
                    title="Starter 7-Day Daily Walk Rhythm",
                    category="walking",
                    challenge_type="solo_template_7d",
                    start_date=today,
                    end_date=today + timedelta(days=7),
                    is_active=True,
                    visibility="private",
                    invite_code="TMPL-WALK7",
                    handicap_mode="improvement",
                    is_template=True,
                ),
                Challenge(
                    creator_user_id=team_user.id,
                    title="Starter 7-Day Hydration & Stretch",
                    category="consistency",
                    challenge_type="solo_template_7d",
                    start_date=today,
                    end_date=today + timedelta(days=7),
                    is_active=True,
                    visibility="private",
                    invite_code="TMPL-HYDR7",
                    handicap_mode="improvement",
                    is_template=True,
                ),
            ]
        )
        dirty = True

    if dirty:
        db.commit()
    return {
        "seeded": True,
        "official_user_id": team_user.id,
        "official_username": "vital_team",
        "sample_posts_count": int(db.scalar(select(func.count(Post.id)).where(Post.is_sample.is_(True))) or 0),
        "communities_count": int(db.scalar(select(func.count(Community.id))) or 0),
        "challenge_templates_count": int(db.scalar(select(func.count(Challenge.id)).where(Challenge.is_template.is_(True))) or 0),
    }
