"""phase0_stabilization

Revision ID: a7c4e1b2d904
Revises: 358f865c0131
Create Date: 2026-12-20 13:40:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

revision: str = "a7c4e1b2d904"
down_revision: str | Sequence[str] | None = "358f865c0131"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Apply Phase 0 schema stabilization updates."""
    json_variant = sa.JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")

    with op.batch_alter_table("activity_evidence") as batch_op:
        batch_op.add_column(
            sa.Column("is_demo", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(sa.Column("provider_name", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("quality_metrics", json_variant, nullable=True))

    with op.batch_alter_table("foods") as batch_op:
        batch_op.add_column(
            sa.Column(
                "nutrient_basis",
                sa.String(length=16),
                nullable=False,
                server_default=sa.text("'cooked'"),
            )
        )

    with op.batch_alter_table("daily_schedule_items") as batch_op:
        batch_op.add_column(sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True))

    with op.batch_alter_table("user_consents") as batch_op:
        batch_op.alter_column(
            "granted",
            existing_type=sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        )

    op.create_table(
        "feature_flags",
        sa.Column("key", sa.String(length=64), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_by", sa.String(length=36), nullable=True),
        sa.PrimaryKeyConstraint("key", name=op.f("pk_feature_flags")),
    )


def downgrade() -> None:
    """Revert Phase 0 schema stabilization updates."""
    op.drop_table("feature_flags")

    with op.batch_alter_table("user_consents") as batch_op:
        batch_op.alter_column(
            "granted",
            existing_type=sa.Boolean(),
            nullable=False,
            server_default=None,
        )

    with op.batch_alter_table("daily_schedule_items") as batch_op:
        batch_op.drop_column("updated_at")

    with op.batch_alter_table("foods") as batch_op:
        batch_op.drop_column("nutrient_basis")

    with op.batch_alter_table("activity_evidence") as batch_op:
        batch_op.drop_column("quality_metrics")
        batch_op.drop_column("provider_name")
        batch_op.drop_column("is_demo")
