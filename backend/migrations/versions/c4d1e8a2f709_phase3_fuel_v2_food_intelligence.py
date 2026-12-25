"""phase3_fuel_v2_food_intelligence

Revision ID: c4d1e8a2f709
Revises: b9e2c4a1f803
Create Date: 2026-12-23 14:35:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

revision: str = "c4d1e8a2f709"
down_revision: str | Sequence[str] | None = "b9e2c4a1f803"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _alter_phase3_existing_tables(json_variant: sa.types.TypeEngine[object]) -> None:
    with op.batch_alter_table("foods") as batch_op:
        batch_op.add_column(sa.Column("verified", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.add_column(sa.Column("allergens", json_variant, nullable=False, server_default=sa.text("'[]'")))
        batch_op.add_column(
            sa.Column("available_nutrients", json_variant, nullable=False, server_default=sa.text("'[]'"))
        )
        batch_op.add_column(
            sa.Column("serving_options", json_variant, nullable=False, server_default=sa.text("'{}'"))
        )
        batch_op.add_column(
            sa.Column("moderation_status", sa.String(length=24), nullable=False, server_default=sa.text("'approved'"))
        )
        batch_op.add_column(sa.Column("created_by_user_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            op.f("fk_foods_created_by_user_id_users"), "users", ["created_by_user_id"], ["id"], ondelete="SET NULL"
        )

    with op.batch_alter_table("meals") as batch_op:
        batch_op.add_column(sa.Column("shared_servings", sa.Float(), nullable=False, server_default=sa.text("1.0")))
        batch_op.add_column(sa.Column("consumed_fraction", sa.Float(), nullable=False, server_default=sa.text("1.0")))
        batch_op.add_column(sa.Column("is_fasting_day", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("entry_metadata", json_variant, nullable=False, server_default=sa.text("'{}'")))

    with op.batch_alter_table("meal_items") as batch_op:
        batch_op.add_column(sa.Column("unit", sa.String(length=24), nullable=True))
        batch_op.add_column(sa.Column("serving_count", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("added_oil_g", sa.Float(), nullable=False, server_default=sa.text("0.0")))
        batch_op.add_column(sa.Column("method_tag", sa.String(length=32), nullable=True))

    with op.batch_alter_table("recipes") as batch_op:
        batch_op.add_column(sa.Column("is_curated_template", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(
            sa.Column("cooking_richness", sa.String(length=24), nullable=False, server_default=sa.text("'standard'"))
        )
        batch_op.add_column(sa.Column("dietary_tags", json_variant, nullable=False, server_default=sa.text("'[]'")))
        batch_op.add_column(sa.Column("prep_minutes", sa.Integer(), nullable=False, server_default=sa.text("25")))


def _create_phase3_tables(json_variant: sa.types.TypeEngine[object]) -> None:
    op.create_table(
        "user_utensil_presets",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("utensil_key", sa.String(length=48), nullable=False),
        sa.Column("label", sa.String(length=80), nullable=False),
        sa.Column("volume_ml", sa.Float(), nullable=False),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_user_utensil_presets_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_user_utensil_presets")),
        sa.UniqueConstraint("user_id", "utensil_key", name="uq_user_utensil_presets_user_utensil"),
    )
    op.create_index(op.f("ix_user_utensil_presets_user_id"), "user_utensil_presets", ["user_id"])

    op.create_table(
        "food_error_reports",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("food_id", sa.String(length=36), nullable=False),
        sa.Column("reporter_user_id", sa.String(length=36), nullable=False),
        sa.Column("issue_type", sa.String(length=48), nullable=False),
        sa.Column("description", sa.String(length=512), nullable=False),
        sa.Column("suggested_correction", json_variant, nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default=sa.text("'open'")),
        sa.Column("resolved_by", sa.String(length=36), nullable=True),
        sa.Column("resolution_note", sa.String(length=512), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["food_id"], ["foods.id"], name=op.f("fk_food_error_reports_food_id_foods"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reporter_user_id"], ["users.id"], name=op.f("fk_food_error_reports_reporter_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_food_error_reports")),
    )
    op.create_index(op.f("ix_food_error_reports_food_id"), "food_error_reports", ["food_id"])
    op.create_index(op.f("ix_food_error_reports_reporter_user_id"), "food_error_reports", ["reporter_user_id"])

    op.create_table(
        "meal_plans",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("week_start_date", sa.Date(), nullable=False),
        sa.Column("dietary_pattern", sa.String(length=32), nullable=True),
        sa.Column("budget_inr_per_day", sa.Integer(), nullable=True),
        sa.Column("max_prep_minutes", sa.Integer(), nullable=False, server_default=sa.text("30")),
        sa.Column("preferences", json_variant, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_meal_plans_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_meal_plans")),
    )
    op.create_index(op.f("ix_meal_plans_user_id"), "meal_plans", ["user_id"])
    op.create_index(op.f("ix_meal_plans_week_start_date"), "meal_plans", ["week_start_date"])

    op.create_table(
        "meal_plan_items",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("meal_plan_id", sa.String(length=36), nullable=False),
        sa.Column("day_index", sa.Integer(), nullable=False),
        sa.Column("slot", sa.String(length=24), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("food_id", sa.String(length=36), nullable=True),
        sa.Column("recipe_id", sa.String(length=36), nullable=True),
        sa.Column("calories", sa.Float(), nullable=False, server_default=sa.text("0.0")),
        sa.Column("protein_g", sa.Float(), nullable=False, server_default=sa.text("0.0")),
        sa.Column("carbs_g", sa.Float(), nullable=False, server_default=sa.text("0.0")),
        sa.Column("fat_g", sa.Float(), nullable=False, server_default=sa.text("0.0")),
        sa.Column("prep_minutes", sa.Integer(), nullable=False, server_default=sa.text("20")),
        sa.Column("estimated_cost_inr", sa.Integer(), nullable=False, server_default=sa.text("50")),
        sa.Column("swapped_from", sa.String(length=160), nullable=True),
        sa.ForeignKeyConstraint(["meal_plan_id"], ["meal_plans.id"], name=op.f("fk_meal_plan_items_meal_plan_id_meal_plans"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_meal_plan_items")),
    )
    op.create_index(op.f("ix_meal_plan_items_meal_plan_id"), "meal_plan_items", ["meal_plan_id"])

    op.create_table(
        "nutrition_challenge_logs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("challenge_code", sa.String(length=48), nullable=False, server_default=sa.text("'clean_plate_30'")),
        sa.Column("log_date", sa.Date(), nullable=False),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("note", sa.String(length=280), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_nutrition_challenge_logs_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_nutrition_challenge_logs")),
    )
    op.create_index(op.f("ix_nutrition_challenge_logs_user_id"), "nutrition_challenge_logs", ["user_id"])
    op.create_index(op.f("ix_nutrition_challenge_logs_log_date"), "nutrition_challenge_logs", ["log_date"])

    op.create_table(
        "supplement_and_fasting_logs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("entry_kind", sa.String(length=24), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("dose_value", sa.Float(), nullable=True),
        sa.Column("dose_unit", sa.String(length=32), nullable=True),
        sa.Column("nutrients_json", json_variant, nullable=False),
        sa.Column("tul_warning", sa.String(length=512), nullable=True),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_supplement_and_fasting_logs_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_supplement_and_fasting_logs")),
    )
    op.create_index(op.f("ix_supplement_and_fasting_logs_user_id"), "supplement_and_fasting_logs", ["user_id"])


def upgrade() -> None:
    """Apply Phase 3 FUEL v2 food catalog, utensils, meal plans, challenges, and log schema."""
    json_variant = sa.JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")
    _alter_phase3_existing_tables(json_variant)
    _create_phase3_tables(json_variant)


def downgrade() -> None:
    """Revert Phase 3 FUEL v2 schema changes cleanly."""
    op.drop_index(op.f("ix_supplement_and_fasting_logs_user_id"), table_name="supplement_and_fasting_logs")
    op.drop_table("supplement_and_fasting_logs")
    op.drop_index(op.f("ix_nutrition_challenge_logs_log_date"), table_name="nutrition_challenge_logs")
    op.drop_index(op.f("ix_nutrition_challenge_logs_user_id"), table_name="nutrition_challenge_logs")
    op.drop_table("nutrition_challenge_logs")
    op.drop_index(op.f("ix_meal_plan_items_meal_plan_id"), table_name="meal_plan_items")
    op.drop_table("meal_plan_items")
    op.drop_index(op.f("ix_meal_plans_week_start_date"), table_name="meal_plans")
    op.drop_index(op.f("ix_meal_plans_user_id"), table_name="meal_plans")
    op.drop_table("meal_plans")
    op.drop_index(op.f("ix_food_error_reports_reporter_user_id"), table_name="food_error_reports")
    op.drop_index(op.f("ix_food_error_reports_food_id"), table_name="food_error_reports")
    op.drop_table("food_error_reports")
    op.drop_index(op.f("ix_user_utensil_presets_user_id"), table_name="user_utensil_presets")
    op.drop_table("user_utensil_presets")

    with op.batch_alter_table("recipes") as batch_op:
        batch_op.drop_column("prep_minutes")
        batch_op.drop_column("dietary_tags")
        batch_op.drop_column("cooking_richness")
        batch_op.drop_column("is_curated_template")

    with op.batch_alter_table("meal_items") as batch_op:
        batch_op.drop_column("method_tag")
        batch_op.drop_column("added_oil_g")
        batch_op.drop_column("serving_count")
        batch_op.drop_column("unit")

    with op.batch_alter_table("meals") as batch_op:
        batch_op.drop_column("entry_metadata")
        batch_op.drop_column("is_fasting_day")
        batch_op.drop_column("consumed_fraction")
        batch_op.drop_column("shared_servings")

    with op.batch_alter_table("foods") as batch_op:
        batch_op.drop_constraint(op.f("fk_foods_created_by_user_id_users"), type_="foreignkey")
        batch_op.drop_column("created_by_user_id")
        batch_op.drop_column("moderation_status")
        batch_op.drop_column("serving_options")
        batch_op.drop_column("available_nutrients")
        batch_op.drop_column("allergens")
        batch_op.drop_column("verified")
