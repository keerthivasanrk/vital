"""Phase 7 Gamification v2 and Adaptive Notification erasure helpers for DPDP deletion."""

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.modules.gamification.models_v2 import (
    DailyDropClaim,
    FlexCardExport,
    LeagueStanding,
    UserReward,
)
from app.modules.platform.models_notifications import NotificationDeliveryLog


def erase_gamification_and_notifications_v2_data(db: Session, user_id: str) -> int:
    """Cascade-erase Phase 7 gamification/notification rows and return derived purge count."""
    derived_purged = 0
    for model in (UserReward, LeagueStanding, DailyDropClaim):
        db.execute(delete(model).where(model.user_id == user_id))
    for model in (FlexCardExport, NotificationDeliveryLog):
        res = db.execute(delete(model).where(model.user_id == user_id))
        derived_purged += int(res.rowcount or 0)
    return derived_purged
