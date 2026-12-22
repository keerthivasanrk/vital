"""Coach, social, consent, and subscription section builders for DPDP data export."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.modules.coach.models import CoachMemory, CoachMessage
from app.modules.health.models import UserHealthScreening
from app.modules.identity.models import UserConsent
from app.modules.platform.models import Subscription
from app.modules.social.models import Follow, Post


def build_secondary_export_sections(db: Session, user_id: str) -> dict[str, Any]:
    """Serialize screening, coach, social, consent, and subscription sections."""
    screening = db.scalar(
        select(UserHealthScreening).where(UserHealthScreening.user_id == user_id)
    )
    coach_memories = db.scalars(
        select(CoachMemory).where(CoachMemory.user_id == user_id)
    ).all()
    coach_messages = db.scalars(
        select(CoachMessage).where(CoachMessage.user_id == user_id)
    ).all()
    posts = db.scalars(select(Post).where(Post.user_id == user_id)).all()
    following = db.scalars(select(Follow).where(Follow.follower_id == user_id)).all()
    followers = db.scalars(select(Follow).where(Follow.followee_id == user_id)).all()
    consents = db.scalars(select(UserConsent).where(UserConsent.user_id == user_id)).all()
    sub = db.scalar(select(Subscription).where(Subscription.user_id == user_id))

    return {
        "health_screening": (
            {
                "parq_responses": screening.parq_responses,
                "parq_flagged": screening.parq_flagged,
                "conditions": screening.conditions,
                "medications": screening.medications,
                "pregnancy_or_breastfeeding": screening.pregnancy_or_breastfeeding,
                "injuries": screening.injuries,
                "ed_safeguard_flag": screening.ed_safeguard_flag,
                "conservative_mode": screening.conservative_mode,
                "conservative_reasons": screening.conservative_reasons,
                "updated_at": format_utc_iso(screening.updated_at),
            }
            if screening
            else None
        ),
        "coach_memories": [
            {
                "id": cm.id,
                "memory_key": cm.memory_key,
                "memory_value": cm.memory_value,
                "source": cm.source,
                "created_at": format_utc_iso(cm.created_at),
            }
            for cm in coach_memories
        ],
        "coach_messages": [
            {
                "id": msg.id,
                "role": msg.role,
                "content": msg.content,
                "created_at": format_utc_iso(msg.created_at),
            }
            for msg in coach_messages
        ],
        "social_posts": [
            {
                "id": p.id,
                "post_type": p.post_type,
                "caption": p.caption,
                "visibility": p.visibility,
                "created_at": format_utc_iso(p.created_at),
            }
            for p in posts
        ],
        "social_follows": {
            "following_user_ids": [f.followee_id for f in following],
            "follower_user_ids": [f.follower_id for f in followers],
        },
        "consents": [
            {
                "consent_type": c.consent_type,
                "policy_version": c.policy_version,
                "granted": c.granted,
                "granted_at": format_utc_iso(c.granted_at),
                "revoked_at": format_utc_iso(c.revoked_at),
            }
            for c in consents
        ],
        "subscription": (
            {
                "plan_code": sub.plan_code,
                "provider": sub.provider,
                "status": sub.status,
                "price_inr": sub.price_inr,
                "current_period_end": format_utc_iso(sub.current_period_end),
            }
            if sub
            else None
        ),
    }
