"""Trophy milestone evaluation, secret masking, and idempotent milestone XP awarding."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.outbox import emit_event
from app.modules.gamification.catalog import seed_gamification_catalog
from app.modules.gamification.models import Achievement, UserAchievement, UserXpBalance, XpLedger
from app.modules.gamification.trophy_metrics import collect_user_trophy_metrics
from app.modules.gamification.xp_rules import compute_level_and_title


def award_milestone_bonus_xp(
    db: Session,
    *,
    user_id: str,
    activity_code: str,
    source_event_key: str,
    xp_amount: int,
    commit: bool = False,
) -> dict[str, Any]:
    """Idempotently credit bounded milestone XP (trophies or daily drop) once per source key."""
    balance = db.get(UserXpBalance, user_id)
    if balance is None:
        balance = UserXpBalance(user_id=user_id, total_xp=0, level=1, title="Beginner")
        db.add(balance)
        db.flush()

    bounded = max(0, min(int(xp_amount), 200))
    existing = db.scalar(
        select(XpLedger).where(XpLedger.user_id == user_id, XpLedger.source_event_key == source_event_key)
    )
    if existing or bounded <= 0:
        return {
            "awarded": False,
            "reason": "duplicate_source_event_key" if existing else "zero_xp",
            "xp_amount": 0,
            "total_xp": balance.total_xp,
            "level": balance.level,
            "title": balance.title,
        }

    row = XpLedger(
        user_id=user_id,
        activity_code=activity_code,
        source_event_key=source_event_key,
        xp_amount=bounded,
        evidence_id=None,
    )
    db.add(row)
    db.flush()
    balance.total_xp += bounded
    balance.level, balance.title = compute_level_and_title(balance.total_xp)
    emit_event(
        db,
        event_type="XP_AWARDED",
        aggregate_type="xp_ledger",
        aggregate_id=row.id,
        payload={
            "user_id": user_id,
            "activity_code": activity_code,
            "xp_amount": bounded,
            "total_xp": balance.total_xp,
            "level": balance.level,
        },
    )
    if commit:
        db.commit()
    return {
        "awarded": True,
        "xp_amount": bounded,
        "total_xp": balance.total_xp,
        "level": balance.level,
        "title": balance.title,
    }


def _serialize_trophy(
    ach: Achievement, *, target: int, progress: int, unlocked: bool, ua: UserAchievement | None
) -> dict[str, Any]:
    masked = bool(ach.is_secret and not unlocked)
    return {
        "id": ach.id,
        "code": ach.code,
        "category": ach.category,
        "name": "Secret Trophy" if masked else ach.name,
        "description": (
            "Keep nurturing calm daily habits to reveal this surprise." if masked else ach.description
        ),
        "tier": ach.tier,
        "rarity": ach.rarity,
        "is_secret": ach.is_secret,
        "icon_key": "secret_lock" if masked else ach.icon_key,
        "target_value": 1 if masked else target,
        "progress_value": 0 if masked else progress,
        "xp_bonus": ach.xp_bonus,
        "unlocked": unlocked,
        "unlocked_at": format_utc_iso(ua.unlocked_at) if (unlocked and ua) else None,
    }


def evaluate_user_trophies(
    db: Session, user_id: str, *, commit: bool = True
) -> list[dict[str, Any]]:
    """Evaluate all trophies for `user_id`, persist unlocks, and award idempotent bonus XP."""
    seed_gamification_catalog(db)
    metrics = collect_user_trophy_metrics(db, user_id)
    achievements = db.scalars(
        select(Achievement).order_by(
            Achievement.category.asc(), Achievement.target_value.asc(), Achievement.code.asc()
        )
    ).all()
    existing_uas = {
        ua.achievement_id: ua
        for ua in db.scalars(select(UserAchievement).where(UserAchievement.user_id == user_id)).all()
    }

    dirty = False
    items: list[dict[str, Any]] = []
    for ach in achievements:
        target = max(1, int(ach.target_value or 1))
        raw_progress = metrics.get(ach.unlock_rule, 0)
        capped_progress = min(raw_progress, target)
        ua = existing_uas.get(ach.id)
        unlocked = raw_progress >= target or (
            ua is not None and (ua.xp_awarded > 0 or ua.progress_value >= target)
        )

        if unlocked:
            final_prog = max(capped_progress, ua.progress_value if ua else 0, target)
            if ua is None:
                ua = UserAchievement(
                    user_id=user_id,
                    achievement_id=ach.id,
                    progress_value=final_prog,
                    xp_awarded=ach.xp_bonus,
                    unlocked_at=utcnow(),
                )
                db.add(ua)
                existing_uas[ach.id] = ua
                emit_event(
                    db,
                    event_type="ACHIEVEMENT_UNLOCKED",
                    aggregate_type="achievement",
                    aggregate_id=ach.id,
                    payload={"user_id": user_id, "code": ach.code, "xp_bonus": ach.xp_bonus},
                )
                dirty = True
            else:
                if ua.progress_value != final_prog:
                    ua.progress_value = final_prog
                    dirty = True
                if ua.xp_awarded == 0 and ach.xp_bonus > 0:
                    ua.xp_awarded = ach.xp_bonus
                    dirty = True

            if ach.xp_bonus > 0:
                xp_res = award_milestone_bonus_xp(
                    db,
                    user_id=user_id,
                    activity_code="trophy_unlock",
                    source_event_key=f"trophy:{ach.code}",
                    xp_amount=ach.xp_bonus,
                    commit=False,
                )
                if xp_res["awarded"]:
                    dirty = True
        elif ua is not None and ua.progress_value != capped_progress:
            ua.progress_value = capped_progress
            dirty = True

        items.append(
            _serialize_trophy(
                ach, target=target, progress=capped_progress, unlocked=unlocked, ua=ua
            )
        )

    if dirty:
        if commit:
            db.commit()
        else:
            db.flush()
    return items


def list_user_trophies(db: Session, user_id: str) -> dict[str, Any]:
    """Evaluate and return full trophy catalog status with counts."""
    items = evaluate_user_trophies(db, user_id, commit=True)
    return {
        "items": items,
        "total_trophies": len(items),
        "unlocked_count": sum(1 for item in items if item["unlocked"]),
    }
