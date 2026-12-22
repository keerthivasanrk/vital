"""phase2_science_engine_and_onboarding

Revision ID: b9e2c4a1f803
Revises: a7c4e1b2d904
Create Date: 2026-12-22 13:15:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

revision: str = "b9e2c4a1f803"
down_revision: str | Sequence[str] | None = "a7c4e1b2d904"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Apply Phase 2 science engine, source registry, health screening, and onboarding schema."""
    json_variant = sa.JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")

    op.create_table(
        "source_registry",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("org", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("publication_year", sa.Integer(), nullable=False),
        sa.Column("url", sa.String(length=512), nullable=False),
        sa.Column("version", sa.String(length=32), nullable=False),
        sa.Column("licence", sa.String(length=120), nullable=False),
        sa.Column("intended_population", sa.String(length=255), nullable=False),
        sa.Column("mapped_rule", sa.String(length=512), nullable=False),
        sa.Column("evidence_limitation", sa.String(length=512), nullable=False),
        sa.Column("last_verified_at", sa.String(length=32), nullable=False),
        sa.Column("reviewer", sa.String(length=120), nullable=False),
        sa.Column(
            "review_status",
            sa.String(length=48),
            nullable=False,
            server_default=sa.text("'pending_clinical_signoff'"),
        ),
        sa.Column(
            "review_notes",
            sa.String(length=512),
            nullable=False,
            server_default=sa.text("''"),
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_source_registry")),
    )

    op.create_table(
        "user_health_screenings",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("parq_responses", json_variant, nullable=False),
        sa.Column("parq_flagged", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("conditions", json_variant, nullable=False),
        sa.Column("medications", json_variant, nullable=False),
        sa.Column(
            "pregnancy_or_breastfeeding",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column("injuries", json_variant, nullable=False),
        sa.Column("ed_safeguard_flag", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("conservative_mode", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("conservative_reasons", json_variant, nullable=False),
        sa.Column(
            "needs_clinical_review",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_user_health_screenings_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_user_health_screenings")),
        sa.UniqueConstraint("user_id", name=op.f("uq_user_health_screenings_user_id")),
    )

    with op.batch_alter_table("health_measurements") as batch_op:
        batch_op.alter_column("weight_kg", existing_type=sa.Float(), nullable=True)
        batch_op.alter_column("height_cm", existing_type=sa.Float(), nullable=True)

    with op.batch_alter_table("health_metrics") as batch_op:
        batch_op.add_column(
            sa.Column(
                "source_ids",
                json_variant,
                nullable=False,
                server_default=sa.text("'[]'"),
            )
        )
        batch_op.add_column(
            sa.Column("bmr_uncertainty_note", sa.String(length=512), nullable=True)
        )

    with op.batch_alter_table("health_targets") as batch_op:
        batch_op.add_column(
            sa.Column(
                "engine_version",
                sa.String(length=32),
                nullable=False,
                server_default=sa.text("'vital-health-v2.0.0'"),
            )
        )
        batch_op.add_column(
            sa.Column(
                "source_ids",
                json_variant,
                nullable=False,
                server_default=sa.text("'[]'"),
            )
        )
        batch_op.add_column(
            sa.Column(
                "explanations",
                json_variant,
                nullable=False,
                server_default=sa.text("'{}'"),
            )
        )
        batch_op.add_column(
            sa.Column("conservative_mode", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(sa.Column("calorie_range_min", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("calorie_range_max", sa.Integer(), nullable=True))

    with op.batch_alter_table("user_settings") as batch_op:
        batch_op.add_column(
            sa.Column("no_numbers_mode", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(
            sa.Column("hide_weight_trends", sa.Boolean(), nullable=False, server_default=sa.false())
        )

    with op.batch_alter_table("user_preferences") as batch_op:
        batch_op.add_column(sa.Column("dietary_pattern", sa.String(length=32), nullable=True))
        batch_op.add_column(
            sa.Column(
                "modalities",
                json_variant,
                nullable=False,
                server_default=sa.text("'[]'"),
            )
        )
        batch_op.add_column(
            sa.Column(
                "onboarding_draft",
                json_variant,
                nullable=False,
                server_default=sa.text("'{}'"),
            )
        )
        batch_op.add_column(
            sa.Column(
                "notification_tone",
                sa.String(length=24),
                nullable=False,
                server_default=sa.text("'gentle'"),
            )
        )
        batch_op.add_column(
            sa.Column(
                "daily_reminder_cap",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("4"),
            )
        )
        batch_op.add_column(
            sa.Column(
                "quiet_hours_start",
                sa.String(length=16),
                nullable=False,
                server_default=sa.text("'22:30'"),
            )
        )
        batch_op.add_column(
            sa.Column(
                "quiet_hours_end",
                sa.String(length=16),
                nullable=False,
                server_default=sa.text("'07:00'"),
            )
        )


def downgrade() -> None:
    """Revert Phase 2 schema changes cleanly."""
    with op.batch_alter_table("user_preferences") as batch_op:
        batch_op.drop_column("quiet_hours_end")
        batch_op.drop_column("quiet_hours_start")
        batch_op.drop_column("daily_reminder_cap")
        batch_op.drop_column("notification_tone")
        batch_op.drop_column("onboarding_draft")
        batch_op.drop_column("modalities")
        batch_op.drop_column("dietary_pattern")

    with op.batch_alter_table("user_settings") as batch_op:
        batch_op.drop_column("hide_weight_trends")
        batch_op.drop_column("no_numbers_mode")

    with op.batch_alter_table("health_targets") as batch_op:
        batch_op.drop_column("calorie_range_max")
        batch_op.drop_column("calorie_range_min")
        batch_op.drop_column("conservative_mode")
        batch_op.drop_column("explanations")
        batch_op.drop_column("source_ids")
        batch_op.drop_column("engine_version")

    with op.batch_alter_table("health_metrics") as batch_op:
        batch_op.drop_column("bmr_uncertainty_note")
        batch_op.drop_column("source_ids")

    with op.batch_alter_table("health_measurements") as batch_op:
        batch_op.alter_column("height_cm", existing_type=sa.Float(), nullable=False)
        batch_op.alter_column("weight_kg", existing_type=sa.Float(), nullable=False)

    op.drop_table("user_health_screenings")
    op.drop_table("source_registry")
