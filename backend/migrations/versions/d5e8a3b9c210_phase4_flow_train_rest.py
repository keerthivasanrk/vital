"""phase4_flow_train_rest

Revision ID: d5e8a3b9c210
Revises: c4d1e8a2f709
Create Date: 2026-12-25 11:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

revision: str = "d5e8a3b9c210"
down_revision: str | Sequence[str] | None = "c4d1e8a2f709"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _alter_phase4_existing_tables(json_variant: sa.types.TypeEngine[object]) -> None:
    with op.batch_alter_table("exercises") as batch_op:
        batch_op.add_column(sa.Column("setup_cues", json_variant, nullable=False, server_default=sa.text("'[]'")))
        batch_op.add_column(
            sa.Column("common_mistakes", json_variant, nullable=False, server_default=sa.text("'[]'"))
        )
        batch_op.add_column(
            sa.Column("contraindications", json_variant, nullable=False, server_default=sa.text("'[]'"))
        )
        batch_op.add_column(sa.Column("pose_key", sa.String(length=64), nullable=True))

    with op.batch_alter_table("workout_sessions") as batch_op:
        batch_op.add_column(sa.Column("session_notes", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("perceived_rpe", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("readiness_adjusted", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("is_deload", sa.Boolean(), nullable=False, server_default=sa.false()))

    with op.batch_alter_table("workout_sets") as batch_op:
        batch_op.add_column(sa.Column("rpe", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("rir", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("is_pr", sa.Boolean(), nullable=False, server_default=sa.false()))

    with op.batch_alter_table("activity_sessions") as batch_op:
        batch_op.add_column(sa.Column("beverage_type", sa.String(length=32), nullable=True))
        batch_op.add_column(
            sa.Column("hydration_factor", sa.Float(), nullable=False, server_default=sa.text("1.0"))
        )
        batch_op.add_column(
            sa.Column("electrolytes_json", json_variant, nullable=False, server_default=sa.text("'{}'"))
        )
        batch_op.add_column(sa.Column("external_sync_id", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("sync_provider", sa.String(length=32), nullable=True))
        batch_op.add_column(sa.Column("note", sa.String(length=280), nullable=True))


def _create_phase4_tables(json_variant: sa.types.TypeEngine[object]) -> None:
    op.create_table(
        "hydration_presets",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("label", sa.String(length=80), nullable=False),
        sa.Column("volume_ml", sa.Integer(), nullable=False),
        sa.Column("beverage_type", sa.String(length=32), nullable=False, server_default=sa.text("'water'")),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_hydration_presets_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_hydration_presets")),
    )
    op.create_index(op.f("ix_hydration_presets_user_id"), "hydration_presets", ["user_id"], unique=False)

    op.create_table(
        "sleep_logs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("log_date", sa.Date(), nullable=False),
        sa.Column("bedtime_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("wake_time_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("duration_hours", sa.Float(), nullable=False),
        sa.Column("quality_1_to_5", sa.Integer(), nullable=False, server_default=sa.text("3")),
        sa.Column("source", sa.String(length=32), nullable=False, server_default=sa.text("'manual'")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_sleep_logs_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_sleep_logs")),
    )
    op.create_index(op.f("ix_sleep_logs_user_id"), "sleep_logs", ["user_id"], unique=False)
    op.create_index(op.f("ix_sleep_logs_log_date"), "sleep_logs", ["log_date"], unique=False)

    op.create_table(
        "readiness_checkins",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("checkin_date", sa.Date(), nullable=False),
        sa.Column("sleep_hours", sa.Float(), nullable=False),
        sa.Column("soreness_1_to_5", sa.Integer(), nullable=False),
        sa.Column("stress_1_to_5", sa.Integer(), nullable=False),
        sa.Column("resting_hr_delta", sa.Integer(), nullable=True),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("band", sa.String(length=24), nullable=False),
        sa.Column("recommendation", sa.String(length=280), nullable=False),
        sa.Column("inputs_json", json_variant, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_readiness_checkins_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_readiness_checkins")),
    )
    op.create_index(op.f("ix_readiness_checkins_user_id"), "readiness_checkins", ["user_id"], unique=False)
    op.create_index(
        op.f("ix_readiness_checkins_checkin_date"), "readiness_checkins", ["checkin_date"], unique=False
    )

    op.create_table(
        "recovery_sessions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("protocol_key", sa.String(length=64), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("note", sa.String(length=280), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_recovery_sessions_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_recovery_sessions")),
    )
    op.create_index(op.f("ix_recovery_sessions_user_id"), "recovery_sessions", ["user_id"], unique=False)

    op.create_table(
        "wearable_sync_events",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("external_id", sa.String(length=128), nullable=False),
        sa.Column("data_kind", sa.String(length=32), nullable=False),
        sa.Column("payload_hash", sa.String(length=64), nullable=False),
        sa.Column("synced_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_wearable_sync_events_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_wearable_sync_events")),
        sa.UniqueConstraint("user_id", "provider", "external_id", name="uq_wearable_sync_user_ext"),
    )
    op.create_index(op.f("ix_wearable_sync_events_user_id"), "wearable_sync_events", ["user_id"], unique=False)


def upgrade() -> None:
    """Apply Phase 4 FLOW v2, TRAIN v2, and REST schema additions."""
    json_variant = sa.JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")
    _alter_phase4_existing_tables(json_variant)
    _create_phase4_tables(json_variant)


def downgrade() -> None:
    """Revert Phase 4 FLOW v2, TRAIN v2, and REST schema changes cleanly."""
    op.drop_index(op.f("ix_wearable_sync_events_user_id"), table_name="wearable_sync_events")
    op.drop_table("wearable_sync_events")
    op.drop_index(op.f("ix_recovery_sessions_user_id"), table_name="recovery_sessions")
    op.drop_table("recovery_sessions")
    op.drop_index(op.f("ix_readiness_checkins_checkin_date"), table_name="readiness_checkins")
    op.drop_index(op.f("ix_readiness_checkins_user_id"), table_name="readiness_checkins")
    op.drop_table("readiness_checkins")
    op.drop_index(op.f("ix_sleep_logs_log_date"), table_name="sleep_logs")
    op.drop_index(op.f("ix_sleep_logs_user_id"), table_name="sleep_logs")
    op.drop_table("sleep_logs")
    op.drop_index(op.f("ix_hydration_presets_user_id"), table_name="hydration_presets")
    op.drop_table("hydration_presets")

    with op.batch_alter_table("activity_sessions") as batch_op:
        batch_op.drop_column("note")
        batch_op.drop_column("sync_provider")
        batch_op.drop_column("external_sync_id")
        batch_op.drop_column("electrolytes_json")
        batch_op.drop_column("hydration_factor")
        batch_op.drop_column("beverage_type")

    with op.batch_alter_table("workout_sets") as batch_op:
        batch_op.drop_column("is_pr")
        batch_op.drop_column("rir")
        batch_op.drop_column("rpe")

    with op.batch_alter_table("workout_sessions") as batch_op:
        batch_op.drop_column("is_deload")
        batch_op.drop_column("readiness_adjusted")
        batch_op.drop_column("perceived_rpe")
        batch_op.drop_column("session_notes")

    with op.batch_alter_table("exercises") as batch_op:
        batch_op.drop_column("pose_key")
        batch_op.drop_column("contraindications")
        batch_op.drop_column("common_mistakes")
        batch_op.drop_column("setup_cues")
