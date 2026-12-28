"""Level ladder and purely cosmetic reward listing and equipping service."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.core.outbox import emit_event
from app.modules.gamification.catalog import seed_gamification_catalog
from app.modules.gamification.models import Reward, UserXpBalance
from app.modules.gamification.models_v2 import UserReward
from app.modules.gamification.xp_rules import LEVEL_TITLES
from app.modules.identity.models import User


def list_rewards(db: Session, user: User) -> dict[str, Any]:
    """List 6 rank tiers and all purely cosmetic rewards with unlock/equip status."""
    seed_gamification_catalog(db)
    bal = db.get(UserXpBalance, user.id)
    level = bal.level if bal else 1
    title = bal.title if bal else "Beginner"
    total_xp = bal.total_xp if bal else 0

    rewards = db.scalars(
        select(Reward).order_by(Reward.required_level.asc(), Reward.reward_type.asc(), Reward.code.asc())
    ).all()
    owned_map = {
        ur.reward_id: ur
        for ur in db.scalars(select(UserReward).where(UserReward.user_id == user.id)).all()
    }

    items: list[dict[str, Any]] = []
    equipped: dict[str, str] = {}
    for rw in rewards:
        ur = owned_map.get(rw.id)
        unlocked = ur is not None or level >= rw.required_level
        is_equipped = bool(ur and ur.is_equipped)
        if is_equipped:
            equipped[ur.equipped_slot or rw.reward_type] = rw.code
        items.append(
            {
                "id": rw.id,
                "code": rw.code,
                "title": rw.title,
                "reward_type": rw.reward_type,
                "slot": rw.reward_type,
                "required_level": rw.required_level,
                "is_competitive_advantage": False,
                "unlocked": unlocked,
                "is_equipped": is_equipped,
                "equipped_slot": ur.equipped_slot if ur else None,
                "unlocked_at": format_utc_iso(ur.unlocked_at) if ur else None,
            }
        )

    levels = [
        {
            "min_level": min_lvl,
            "title": label,
            "xp_required": (min_lvl - 1) * 150,
            "unlocked": level >= min_lvl,
        }
        for min_lvl, label in reversed(LEVEL_TITLES)
    ]

    return {
        "level": level,
        "title": title,
        "total_xp": total_xp,
        "levels": levels,
        "equipped": equipped,
        "items": items,
    }


def equip_cosmetic_reward(db: Session, user: User, reward_code: str) -> dict[str, Any]:
    """Equip an unlocked purely cosmetic reward into its visual slot."""
    seed_gamification_catalog(db)
    code_clean = reward_code.strip()
    rw = db.scalar(select(Reward).where(Reward.code == code_clean))
    if rw is None:
        raise VitalAppError(
            status_code=404,
            error_code="reward_not_found",
            title="Reward Not Found",
            detail=f"Cosmetic reward '{reward_code}' was not found.",
        )
    if rw.is_competitive_advantage:
        raise VitalAppError(
            status_code=403,
            error_code="competitive_reward_forbidden",
            title="Reward Policy Violation",
            detail="Only purely cosmetic rewards may be equipped.",
        )

    bal = db.get(UserXpBalance, user.id)
    user_level = bal.level if bal else 1
    ur = db.scalar(
        select(UserReward).where(UserReward.user_id == user.id, UserReward.reward_id == rw.id)
    )
    if ur is None and user_level < rw.required_level:
        raise VitalAppError(
            status_code=403,
            error_code="reward_locked",
            title="Reward Locked",
            detail=f"Reach Level {rw.required_level} or unlock '{rw.title}' before equipping.",
        )

    slot = rw.reward_type
    for other in db.scalars(
        select(UserReward).where(
            UserReward.user_id == user.id,
            UserReward.is_equipped.is_(True),
            UserReward.equipped_slot == slot,
        )
    ).all():
        other.is_equipped = False

    if ur is None:
        ur = UserReward(
            user_id=user.id,
            reward_id=rw.id,
            equipped_slot=slot,
            is_equipped=True,
            unlocked_at=utcnow(),
        )
        db.add(ur)
    else:
        ur.equipped_slot = slot
        ur.is_equipped = True

    emit_event(
        db,
        event_type="REWARD_EQUIPPED",
        aggregate_type="user_reward",
        aggregate_id=rw.id,
        payload={"user_id": user.id, "code": rw.code, "slot": slot},
    )
    db.commit()
    return {
        "equipped": True,
        "code": rw.code,
        "title": rw.title,
        "slot": slot,
        "is_competitive_advantage": False,
    }
