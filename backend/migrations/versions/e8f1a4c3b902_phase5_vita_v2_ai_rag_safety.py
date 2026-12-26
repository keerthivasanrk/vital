"""phase5_vita_v2_ai_rag_safety

Revision ID: e8f1a4c3b902
Revises: d5e8a3b9c210
Create Date: 2026-12-26 01:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

revision: str = "e8f1a4c3b902"
down_revision: str | Sequence[str] | None = "d5e8a3b9c210"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _alter_phase5_existing_tables(json_variant: sa.types.TypeEngine[object]) -> None:
    with op.batch_alter_table("user_preferences") as batch_op:
        batch_op.add_column(
            sa.Column("vita_tone", sa.String(length=24), nullable=False, server_default=sa.text("'gentle'"))
        )
        batch_op.add_column(
            sa.Column("vita_language", sa.String(length=8), nullable=False, server_default=sa.text("'en'"))
        )
        batch_op.add_column(
            sa.Column("muted_insight_categories", json_variant, nullable=False, server_default=sa.text("'[]'"))
        )

    with op.batch_alter_table("coach_sessions") as batch_op:
        batch_op.add_column(sa.Column("title", sa.String(length=160), nullable=True))
        batch_op.add_column(
            sa.Column("locale", sa.String(length=8), nullable=False, server_default=sa.text("'en'"))
        )
        batch_op.add_column(
            sa.Column("tone", sa.String(length=24), nullable=False, server_default=sa.text("'gentle'"))
        )
        batch_op.add_column(sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True))

    with op.batch_alter_table("coach_messages") as batch_op:
        batch_op.add_column(
            sa.Column("rich_cards", json_variant, nullable=False, server_default=sa.text("'[]'"))
        )
        batch_op.add_column(
            sa.Column("citations", json_variant, nullable=False, server_default=sa.text("'[]'"))
        )
        batch_op.add_column(
            sa.Column("tool_traces", json_variant, nullable=False, server_default=sa.text("'[]'"))
        )
        batch_op.add_column(
            sa.Column("safety_flags", json_variant, nullable=False, server_default=sa.text("'[]'"))
        )


def _create_phase5_tables(json_variant: sa.types.TypeEngine[object]) -> None:
    op.create_table(
        "vita_action_previews",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("session_id", sa.String(length=36), nullable=True),
        sa.Column("action_type", sa.String(length=48), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("summary", sa.String(length=320), nullable=False),
        sa.Column("payload_json", json_variant, nullable=False),
        sa.Column("rollback_payload_json", json_variant, nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default=sa.text("'pending'")),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("committed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("undone_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_vita_action_previews_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_vita_action_previews")),
    )
    op.create_index(op.f("ix_vita_action_previews_user_id"), "vita_action_previews", ["user_id"], unique=False)

    op.create_table(
        "vita_rag_chunks",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("source_id", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("section", sa.String(length=120), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("licence", sa.String(length=64), nullable=False),
        sa.Column("url", sa.String(length=255), nullable=False),
        sa.Column("is_paraphrased_summary", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("commercial_redistribution_allowed", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("summary_text", sa.Text(), nullable=False),
        sa.Column("keywords_json", json_variant, nullable=False),
        sa.Column("embedding_json", json_variant, nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_vita_rag_chunks")),
    )
    op.create_index(op.f("ix_vita_rag_chunks_source_id"), "vita_rag_chunks", ["source_id"], unique=False)

    op.create_table(
        "vita_ai_invocation_logs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=True),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("model", sa.String(length=64), nullable=False),
        sa.Column("prompt_tokens", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("completion_tokens", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("estimated_cost_usd", sa.Float(), nullable=False, server_default=sa.text("0.0")),
        sa.Column("latency_ms", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("safety_escalated", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("grounded_ok", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_vita_ai_invocation_logs")),
    )
    op.create_index(op.f("ix_vita_ai_invocation_logs_user_id"), "vita_ai_invocation_logs", ["user_id"], unique=False)

    op.create_table(
        "vita_safety_escalations",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("category", sa.String(length=48), nullable=False),
        sa.Column("severity", sa.String(length=24), nullable=False),
        sa.Column("trigger_code", sa.String(length=64), nullable=False),
        sa.Column("redacted_excerpt", sa.String(length=200), nullable=False),
        sa.Column("conservative_activated", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("helpline_shown", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_vita_safety_escalations_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_vita_safety_escalations")),
    )
    op.create_index(op.f("ix_vita_safety_escalations_user_id"), "vita_safety_escalations", ["user_id"], unique=False)


def upgrade() -> None:
    """Apply Phase 5 VITA v2 preferences, sessions, messages, action previews, RAG, logs, and safety schema."""
    json_variant = sa.JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")
    _alter_phase5_existing_tables(json_variant)
    _create_phase5_tables(json_variant)


def downgrade() -> None:
    """Revert Phase 5 VITA v2 schema additions cleanly."""
    op.drop_index(op.f("ix_vita_safety_escalations_user_id"), table_name="vita_safety_escalations")
    op.drop_table("vita_safety_escalations")
    op.drop_index(op.f("ix_vita_ai_invocation_logs_user_id"), table_name="vita_ai_invocation_logs")
    op.drop_table("vita_ai_invocation_logs")
    op.drop_index(op.f("ix_vita_rag_chunks_source_id"), table_name="vita_rag_chunks")
    op.drop_table("vita_rag_chunks")
    op.drop_index(op.f("ix_vita_action_previews_user_id"), table_name="vita_action_previews")
    op.drop_table("vita_action_previews")

    with op.batch_alter_table("coach_messages") as batch_op:
        batch_op.drop_column("safety_flags")
        batch_op.drop_column("tool_traces")
        batch_op.drop_column("citations")
        batch_op.drop_column("rich_cards")

    with op.batch_alter_table("coach_sessions") as batch_op:
        batch_op.drop_column("updated_at")
        batch_op.drop_column("tone")
        batch_op.drop_column("locale")
        batch_op.drop_column("title")

    with op.batch_alter_table("user_preferences") as batch_op:
        batch_op.drop_column("muted_insight_categories")
        batch_op.drop_column("vita_language")
        batch_op.drop_column("vita_tone")
