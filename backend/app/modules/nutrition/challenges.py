"""Clean Plate 30 forgiving challenge and supplement/fasting log facade."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, user_local_day_bounds
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile
from app.modules.nutrition.models import NutritionChallengeLog
from app.modules.nutrition.schemas_planner import CleanPlateLogRequest
from app.modules.nutrition.supplement_fasting import (
    list_supplement_fasting_logs,
    log_supplement_fasting,
)

__all__ = [
    "get_clean_plate_status",
    "list_supplement_fasting_logs",
    "log_clean_plate_day",
    "log_supplement_fasting",
]


def _user_timezone(db: Session, user_id: str) -> str:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    return profile.timezone if profile else "Asia/Kolkata"


def get_clean_plate_status(db: Session, user: User) -> dict[str, Any]:
    """Return forgiving Clean Plate 30 progress (missed days never reset completed days)."""
    today, _, _ = user_local_day_bounds(_user_timezone(db, user.id))
    rows = db.scalars(
        select(NutritionChallengeLog)
        .where(
            NutritionChallengeLog.user_id == user.id,
            NutritionChallengeLog.challenge_code == "clean_plate_30",
        )
        .order_by(NutritionChallengeLog.log_date.desc())
    ).all()

    completed_dates = {row.log_date for row in rows if row.completed}
    completed_days = len(completed_dates)
    target_days = 30

    if completed_days == 0:
        grace_message = (
            "Start whenever you feel ready—missed days never reset your Clean Plate progress."
        )
    elif completed_days >= target_days:
        grace_message = (
            "Clean Plate 30 milestone reached! Keep nourishing yourself at your own pace."
        )
    else:
        grace_message = (
            "Steady rhythm—missed days never reset your completed days; pick up right where you left off."
        )

    return {
        "challenge_code": "clean_plate_30",
        "today": str(today),
        "completed_days": completed_days,
        "target_days": target_days,
        "progress_pct": round(min(100.0, (completed_days / target_days) * 100.0), 1),
        "logged_today": today in completed_dates,
        "grace_message": grace_message,
        "recent_logs": [
            {
                "id": row.id,
                "log_date": str(row.log_date),
                "completed": bool(row.completed),
                "note": row.note,
                "created_at": format_utc_iso(row.created_at),
            }
            for row in rows[:30]
        ],
    }


def log_clean_plate_day(
    db: Session, user: User, payload: CleanPlateLogRequest
) -> dict[str, Any]:
    """Upsert Clean Plate 30 check-in for the user's local date without resetting past days."""
    require_health_consent(db, user.id)
    today, _, _ = user_local_day_bounds(_user_timezone(db, user.id))
    target_date = payload.log_date or today

    existing = db.scalar(
        select(NutritionChallengeLog).where(
            NutritionChallengeLog.user_id == user.id,
            NutritionChallengeLog.challenge_code == "clean_plate_30",
            NutritionChallengeLog.log_date == target_date,
        )
    )
    if existing is not None:
        existing.completed = bool(payload.completed)
        existing.note = payload.note.strip() if payload.note else existing.note
    else:
        db.add(
            NutritionChallengeLog(
                user_id=user.id,
                challenge_code="clean_plate_30",
                log_date=target_date,
                completed=bool(payload.completed),
                note=payload.note.strip() if payload.note else None,
            )
        )
    db.commit()
    return get_clean_plate_status(db, user)
