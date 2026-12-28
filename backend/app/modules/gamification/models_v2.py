"""Phase 7 SQLAlchemy models for UserRewards, Seasons, Weekly Leagues, Daily Drops, and Skia Flex Cards."""

from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, new_uuid, utcnow


class UserReward(Base):
    """Unlocked and optionally equipped cosmetic reward owned by a user."""

    __tablename__ = "user_rewards"
    __table_args__ = (
        UniqueConstraint("user_id", "reward_id", name="uq_user_reward_pair"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reward_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("rewards.id", ondelete="CASCADE"), nullable=False, index=True
    )
    equipped_slot: Mapped[str | None] = mapped_column(String(32), nullable=True)
    is_equipped: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    unlocked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class Season(Base):
    """Themed seasonal progression cycle with non-shaming cosmetic milestones."""

    __tablename__ = "seasons"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    theme_key: Mapped[str] = mapped_column(String(48), nullable=False, default="aura_core")
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    cosmetic_reward_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class LeagueStanding(Base):
    """Opt-in non-shaming weekly league standing for a user within a season."""

    __tablename__ = "league_standings"
    __table_args__ = (
        UniqueConstraint("season_id", "week_key", "user_id", name="uq_league_standing_season_week_user"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    season_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("seasons.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    week_key: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    division: Mapped[str] = mapped_column(String(32), nullable=False, default="Open")
    weekly_xp: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    healthy_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rank_position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    promoted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class DailyDropClaim(Base):
    """Bounded 1-per-local-date Daily Drop appreciation claim."""

    __tablename__ = "daily_drop_claims"
    __table_args__ = (
        UniqueConstraint("user_id", "local_date", name="uq_daily_drop_user_date"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    local_date: Mapped[date] = mapped_column(Date, nullable=False)
    drop_kind: Mapped[str] = mapped_column(String(32), nullable=False, default="xp_spark")
    reward_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    xp_awarded: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class FlexCardExport(Base):
    """Privacy-safe Skia Flex Card milestone export record."""

    __tablename__ = "flex_card_exports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    template_key: Mapped[str] = mapped_column(String(48), nullable=False, default="aura_dark")
    card_kind: Mapped[str] = mapped_column(String(32), nullable=False, default="rhythm_milestone")
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    metric_summary: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    hide_body_weight: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    verification_tier: Mapped[str] = mapped_column(
        String(32), nullable=False, default="T0_self_report"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
