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


def erase_gamification_and_notifications_v2_data(db: Session, user_id: str) -> None:
    """Cascade-erase all Phase 7 user-owned gamification and notification delivery records."""
    for model in (
        UserReward,
        LeagueStanding,
        DailyDropClaim,
        FlexCardExport,
        NotificationDeliveryLog,
    ):
        db.execute(delete(model).where(model.user_id == user_id))
