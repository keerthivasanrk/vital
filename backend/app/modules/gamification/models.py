"""SQLAlchemy models for the Gamification domain."""

from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, JSONVariant, new_uuid, utcnow
from app.modules.gamification.models_v2 import (
    DailyDropClaim,
    FlexCardExport,
    LeagueStanding,
    Season,
    UserReward,
)

__all__ = [
    "Achievement",
    "Challenge",
    "ChallengeInvite",
    "ChallengeMember",
    "ChallengeResult",
    "DailyDropClaim",
    "FlexCardExport",
    "LeaderboardSnapshot",
    "LeagueStanding",
    "Reward",
    "Season",
    "Streak",
    "UserAchievement",
    "UserReward",
    "UserXpBalance",
    "XpLedger",
]


class XpLedger(Base):
    __tablename__ = "xp_ledger"
    __table_args__ = (
        UniqueConstraint("user_id", "source_event_key", name="uq_xp_ledger_user_source_key"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    activity_code: Mapped[str] = mapped_column(String(64), nullable=False)
    source_event_key: Mapped[str] = mapped_column(String(128), nullable=False)
    xp_amount: Mapped[int] = mapped_column(Integer, nullable=False)
    evidence_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class UserXpBalance(Base):
    __tablename__ = "user_xp_balances"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    total_xp: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    level: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    title: Mapped[str] = mapped_column(String(48), nullable=False, default="Beginner")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )


class Achievement(Base):
    __tablename__ = "achievements"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    xp_bonus: Mapped[int] = mapped_column(Integer, nullable=False, default=25)
    tier: Mapped[str] = mapped_column(String(20), nullable=False, default="bronze")
    is_secret: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    icon_key: Mapped[str] = mapped_column(String(64), nullable=False, default="trophy")
    unlock_rule: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    target_value: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    rarity: Mapped[str] = mapped_column(String(24), nullable=False, default="common")


class UserAchievement(Base):
    __tablename__ = "user_achievements"
    __table_args__ = (
        UniqueConstraint("user_id", "achievement_id", name="uq_user_achievement"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    achievement_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("achievements.id", ondelete="CASCADE"), nullable=False
    )
    progress_value: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    xp_awarded: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Streak(Base):
    __tablename__ = "streaks"
    __table_args__ = (
        Index("ix_streaks_user_category", "user_id", "category", unique=True),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    current_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    longest_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    recovery_grace_days_remaining: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    weekly_goal_days: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    grace_refill_month: Mapped[str | None] = mapped_column(String(7), nullable=True)
    planned_recovery_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_active_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    paused_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    comeback_message: Mapped[str | None] = mapped_column(String(255), nullable=True)


class Challenge(Base):
    __tablename__ = "challenges"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    creator_user_id: Mapped[str] = mapped_column(String(36), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(48), nullable=False, default="consistency")
    challenge_type: Mapped[str] = mapped_column(String(32), nullable=False, default="friend_battle_7d")
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    visibility: Mapped[str] = mapped_column(String(20), nullable=False, default="private")
    invite_code: Mapped[str | None] = mapped_column(String(24), unique=True, nullable=True)
    handicap_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="improvement")
    is_template: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    rules: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)


class ChallengeMember(Base):
    __tablename__ = "challenge_members"
    __table_args__ = (
        UniqueConstraint("challenge_id", "user_id", name="uq_challenge_member"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    challenge_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("challenges.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class ChallengeResult(Base):
    __tablename__ = "challenge_results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    challenge_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(String(36), nullable=False)
    final_rank: Mapped[int] = mapped_column(Integer, nullable=False)
    final_score: Mapped[float] = mapped_column(Float, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class LeaderboardSnapshot(Base):
    __tablename__ = "leaderboard_snapshots"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    category: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    period_key: Mapped[str] = mapped_column(String(32), nullable=False)
    rankings: Mapped[list[dict[str, Any]]] = mapped_column(JSONVariant, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)


class Reward(Base):
    __tablename__ = "rewards"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    reward_type: Mapped[str] = mapped_column(String(32), nullable=False)  # frame, badge, voucher
    required_level: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_competitive_advantage: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class ChallengeInvite(Base):
    """Consensual invitation to join a private or crew-scoped 7-day Battle."""

    __tablename__ = "challenge_invites"
    __table_args__ = (
        UniqueConstraint("challenge_id", "invitee_user_id", name="uq_challenge_invite_pair"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    challenge_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("challenges.id", ondelete="CASCADE"), nullable=False, index=True
    )
    inviter_user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    invitee_user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

