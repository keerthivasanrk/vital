"""phase7_gamification_notifications

Revision ID: a8c4e7f2b904
Revises: f9b2c5d4e103
Create Date: 2026-12-28 03:30:00.000000
"""

from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa
from alembic import op
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

revision: str = "a8c4e7f2b904"
down_revision: str | Sequence[str] | None = "f9b2c5d4e103"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _alter_phase7_existing_tables(json_variant: sa.types.TypeEngine[Any]) -> None:
    with op.batch_alter_table("achievements") as batch_op:
        batch_op.add_column(sa.Column("tier", sa.String(20), nullable=False, server_default=sa.text("'bronze'")))
        batch_op.add_column(sa.Column("is_secret", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("icon_key", sa.String(64), nullable=False, server_default=sa.text("'trophy'")))
        batch_op.add_column(sa.Column("unlock_rule", sa.String(64), nullable=False, server_default=sa.text("''")))
        batch_op.add_column(sa.Column("target_value", sa.Integer(), nullable=False, server_default=sa.text("1")))
        batch_op.add_column(sa.Column("rarity", sa.String(24), nullable=False, server_default=sa.text("'common'")))

    with op.batch_alter_table("user_achievements") as batch_op:
        batch_op.add_column(sa.Column("progress_value", sa.Integer(), nullable=False, server_default=sa.text("0")))
        batch_op.add_column(sa.Column("xp_awarded", sa.Integer(), nullable=False, server_default=sa.text("0")))

    with op.batch_alter_table("streaks") as batch_op:
        batch_op.add_column(sa.Column("weekly_goal_days", sa.Integer(), nullable=False, server_default=sa.text("5")))
        batch_op.add_column(sa.Column("grace_refill_month", sa.String(7), nullable=True))
        batch_op.add_column(sa.Column("planned_recovery_days", sa.Integer(), nullable=False, server_default=sa.text("0")))
        batch_op.add_column(sa.Column("paused_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("comeback_message", sa.String(255), nullable=True))

    with op.batch_alter_table("notifications") as batch_op:
        batch_op.add_column(sa.Column("deep_link", sa.String(255), nullable=True))
        batch_op.add_column(sa.Column("action_buttons", json_variant, nullable=False, server_default=sa.text("'[]'")))
        batch_op.add_column(sa.Column("delivery_channel", sa.String(24), nullable=False, server_default=sa.text("'in_app'")))
        batch_op.add_column(sa.Column("push_status", sa.String(24), nullable=False, server_default=sa.text("'skipped'")))
        batch_op.add_column(sa.Column("tone", sa.String(24), nullable=False, server_default=sa.text("'gentle'")))
        batch_op.add_column(sa.Column("dismissed_at", sa.DateTime(timezone=True), nullable=True))

    with op.batch_alter_table("notification_preferences") as batch_op:
        batch_op.add_column(sa.Column("recovery_reminders", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.add_column(sa.Column("weekly_weighin_reminders", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("checkin_reminders", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.add_column(sa.Column("battle_notifications", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.add_column(sa.Column("coach_notifications", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.add_column(sa.Column("daily_drop_notifications", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.add_column(sa.Column("push_enabled", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.add_column(sa.Column("daily_cap", sa.Integer(), nullable=False, server_default=sa.text("4")))
        batch_op.add_column(sa.Column("preferred_tone", sa.String(24), nullable=False, server_default=sa.text("'gentle'")))
        batch_op.add_column(sa.Column("smart_suppression_enabled", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.add_column(sa.Column("ignored_categories", json_variant, nullable=False, server_default=sa.text("'{}'")))
        batch_op.add_column(sa.Column("prime_prompt_shown", sa.Boolean(), nullable=False, server_default=sa.false()))


def _create_phase7_tables() -> None:
    op.create_table(
        "user_rewards",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("user_id", sa.String(36), nullable=False),
        sa.Column("reward_id", sa.String(36), nullable=False),
        sa.Column("equipped_slot", sa.String(32), nullable=True),
        sa.Column("is_equipped", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("unlocked_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_user_rewards_user_id_users"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reward_id"], ["rewards.id"], name=op.f("fk_user_rewards_reward_id_rewards"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_user_rewards")),
        sa.UniqueConstraint("user_id", "reward_id", name="uq_user_reward_pair"),
    )
    op.create_index(op.f("ix_user_rewards_user_id"), "user_rewards", ["user_id"], unique=False)
    op.create_index(op.f("ix_user_rewards_reward_id"), "user_rewards", ["reward_id"], unique=False)

    op.create_table(
        "seasons",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("code", sa.String(64), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        sa.Column("theme_key", sa.String(48), nullable=False, server_default=sa.text("'aura_core'")),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("cosmetic_reward_code", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_seasons")),
        sa.UniqueConstraint("code", name=op.f("uq_seasons_code")),
    )

    op.create_table(
        "league_standings",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("season_id", sa.String(36), nullable=False),
        sa.Column("user_id", sa.String(36), nullable=False),
        sa.Column("week_key", sa.String(16), nullable=False),
        sa.Column("division", sa.String(32), nullable=False, server_default=sa.text("'Open'")),
        sa.Column("weekly_xp", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("healthy_days", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("rank_position", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("promoted", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["season_id"], ["seasons.id"], name=op.f("fk_league_standings_season_id_seasons"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_league_standings_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_league_standings")),
        sa.UniqueConstraint("season_id", "week_key", "user_id", name="uq_league_standing_season_week_user"),
    )
    op.create_index(op.f("ix_league_standings_season_id"), "league_standings", ["season_id"], unique=False)
    op.create_index(op.f("ix_league_standings_user_id"), "league_standings", ["user_id"], unique=False)
    op.create_index(op.f("ix_league_standings_week_key"), "league_standings", ["week_key"], unique=False)

    op.create_table(
        "daily_drop_claims",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("user_id", sa.String(36), nullable=False),
        sa.Column("local_date", sa.Date(), nullable=False),
        sa.Column("drop_kind", sa.String(32), nullable=False, server_default=sa.text("'xp_spark'")),
        sa.Column("reward_code", sa.String(64), nullable=True),
        sa.Column("xp_awarded", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("idempotency_key", sa.String(128), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_daily_drop_claims_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_daily_drop_claims")),
        sa.UniqueConstraint("idempotency_key", name=op.f("uq_daily_drop_claims_idempotency_key")),
        sa.UniqueConstraint("user_id", "local_date", name="uq_daily_drop_user_date"),
    )
    op.create_index(op.f("ix_daily_drop_claims_user_id"), "daily_drop_claims", ["user_id"], unique=False)

    op.create_table(
        "flex_card_exports",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("user_id", sa.String(36), nullable=False),
        sa.Column("template_key", sa.String(48), nullable=False, server_default=sa.text("'aura_dark'")),
        sa.Column("card_kind", sa.String(32), nullable=False, server_default=sa.text("'rhythm_milestone'")),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("metric_summary", sa.String(200), nullable=False, server_default=sa.text("''")),
        sa.Column("hide_body_weight", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("verification_tier", sa.String(32), nullable=False, server_default=sa.text("'T0_self_report'")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_flex_card_exports_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_flex_card_exports")),
    )
    op.create_index(op.f("ix_flex_card_exports_user_id"), "flex_card_exports", ["user_id"], unique=False)

    op.create_table(
        "notification_delivery_logs",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("user_id", sa.String(36), nullable=True),
        sa.Column("notification_id", sa.String(36), nullable=True),
        sa.Column("category", sa.String(32), nullable=False),
        sa.Column("channel", sa.String(24), nullable=False, server_default=sa.text("'in_app'")),
        sa.Column("status", sa.String(24), nullable=False, server_default=sa.text("'delivered'")),
        sa.Column("suppressed_reason", sa.String(64), nullable=True),
        sa.Column("tone", sa.String(24), nullable=False, server_default=sa.text("'gentle'")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_notification_delivery_logs_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notification_delivery_logs")),
    )
    op.create_index(op.f("ix_notification_delivery_logs_user_id"), "notification_delivery_logs", ["user_id"], unique=False)
    op.create_index(op.f("ix_notification_delivery_logs_notification_id"), "notification_delivery_logs", ["notification_id"], unique=False)


def upgrade() -> None:
    """Apply Phase 7 Gamification v2 and Adaptive Notification schema additions."""
    json_variant = sa.JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")
    _alter_phase7_existing_tables(json_variant)
    _create_phase7_tables()


def downgrade() -> None:
    """Revert Phase 7 Gamification v2 and Adaptive Notification schema additions cleanly."""
    drop_specs = (
        ("notification_delivery_logs", ("ix_notification_delivery_logs_notification_id", "ix_notification_delivery_logs_user_id")),
        ("flex_card_exports", ("ix_flex_card_exports_user_id",)),
        ("daily_drop_claims", ("ix_daily_drop_claims_user_id",)),
        ("league_standings", ("ix_league_standings_week_key", "ix_league_standings_user_id", "ix_league_standings_season_id")),
        ("seasons", ()),
        ("user_rewards", ("ix_user_rewards_reward_id", "ix_user_rewards_user_id")),
    )
    for tbl, indexes in drop_specs:
        for idx in indexes:
            op.drop_index(op.f(idx), table_name=tbl)
        op.drop_table(tbl)

    drop_cols = (
        ("notification_preferences", ("prime_prompt_shown", "ignored_categories", "smart_suppression_enabled", "preferred_tone", "daily_cap", "push_enabled", "daily_drop_notifications", "coach_notifications", "battle_notifications", "checkin_reminders", "weekly_weighin_reminders", "recovery_reminders")),
        ("notifications", ("dismissed_at", "tone", "push_status", "delivery_channel", "action_buttons", "deep_link")),
        ("streaks", ("comeback_message", "paused_at", "planned_recovery_days", "grace_refill_month", "weekly_goal_days")),
        ("user_achievements", ("xp_awarded", "progress_value")),
        ("achievements", ("rarity", "target_value", "unlock_rule", "icon_key", "is_secret", "tier")),
    )
    for tbl, cols in drop_cols:
        with op.batch_alter_table(tbl) as batch_op:
            for col in cols:
                batch_op.drop_column(col)
