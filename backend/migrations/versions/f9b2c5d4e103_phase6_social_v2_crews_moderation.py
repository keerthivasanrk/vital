"""phase6_social_v2_crews_moderation

Revision ID: f9b2c5d4e103
Revises: e8f1a4c3b902
Create Date: 2026-12-26 14:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f9b2c5d4e103"
down_revision: str | Sequence[str] | None = "e8f1a4c3b902"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _alter_phase6_existing_tables() -> None:
    with op.batch_alter_table("follows") as batch_op:
        batch_op.add_column(sa.Column("status", sa.String(20), nullable=False, server_default=sa.text("'accepted'")))

    with op.batch_alter_table("posts") as batch_op:
        batch_op.add_column(sa.Column("macros_visible", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("blur_preview", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("is_sample", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("wellbeing_score", sa.Float(), nullable=False, server_default=sa.text("1.0")))
        batch_op.add_column(sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True))

    with op.batch_alter_table("post_media") as batch_op:
        batch_op.add_column(sa.Column("thumbnail_key", sa.String(255), nullable=True))
        batch_op.add_column(sa.Column("caption_vtt_key", sa.String(255), nullable=True))
        batch_op.add_column(sa.Column("provider_asset_id", sa.String(120), nullable=True))
        batch_op.add_column(sa.Column("duration_seconds", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("status", sa.String(24), nullable=False, server_default=sa.text("'ready'")))

    with op.batch_alter_table("reports") as batch_op:
        batch_op.add_column(sa.Column("priority_tier", sa.String(32), nullable=False, server_default=sa.text("'standard_15d'")))
        batch_op.add_column(sa.Column("sla_due_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("resolution_action", sa.String(40), nullable=True))
        batch_op.add_column(sa.Column("resolution_note", sa.String(500), nullable=True))
        batch_op.add_column(sa.Column("moderator_user_id", sa.String(36), nullable=True))
        batch_op.create_foreign_key(
            op.f("fk_reports_moderator_user_id_users"), "users", ["moderator_user_id"], ["id"], ondelete="SET NULL"
        )

    with op.batch_alter_table("communities") as batch_op:
        batch_op.add_column(sa.Column("invite_code", sa.String(24), nullable=True))
        batch_op.add_column(sa.Column("is_official", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.create_unique_constraint(op.f("uq_communities_invite_code"), ["invite_code"])

    with op.batch_alter_table("challenges") as batch_op:
        batch_op.add_column(sa.Column("visibility", sa.String(20), nullable=False, server_default=sa.text("'private'")))
        batch_op.add_column(sa.Column("invite_code", sa.String(24), nullable=True))
        batch_op.add_column(sa.Column("handicap_mode", sa.String(24), nullable=False, server_default=sa.text("'improvement'")))
        batch_op.add_column(sa.Column("is_template", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.create_unique_constraint(op.f("uq_challenges_invite_code"), ["invite_code"])


def _create_phase6_tables() -> None:
    op.create_table(
        "user_mutes",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("muter_user_id", sa.String(36), nullable=False),
        sa.Column("muted_user_id", sa.String(36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["muter_user_id"], ["users.id"], name=op.f("fk_user_mutes_muter_user_id_users"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["muted_user_id"], ["users.id"], name=op.f("fk_user_mutes_muted_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_user_mutes")),
        sa.UniqueConstraint("muter_user_id", "muted_user_id", name="uq_user_mute_pair"),
    )
    op.create_index(op.f("ix_user_mutes_muter_user_id"), "user_mutes", ["muter_user_id"], unique=False)
    op.create_index(op.f("ix_user_mutes_muted_user_id"), "user_mutes", ["muted_user_id"], unique=False)

    op.create_table(
        "story_views",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("story_id", sa.String(36), nullable=False),
        sa.Column("viewer_user_id", sa.String(36), nullable=False),
        sa.Column("viewed_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["story_id"], ["stories.id"], name=op.f("fk_story_views_story_id_stories"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["viewer_user_id"], ["users.id"], name=op.f("fk_story_views_viewer_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_story_views")),
        sa.UniqueConstraint("story_id", "viewer_user_id", name="uq_story_view_pair"),
    )
    op.create_index(op.f("ix_story_views_story_id"), "story_views", ["story_id"], unique=False)
    op.create_index(op.f("ix_story_views_viewer_user_id"), "story_views", ["viewer_user_id"], unique=False)

    op.create_table(
        "inbox_message_reactions",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("message_id", sa.String(36), nullable=False),
        sa.Column("user_id", sa.String(36), nullable=False),
        sa.Column("reaction", sa.String(24), nullable=False, server_default=sa.text("'cheer'")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["message_id"], ["inbox_messages.id"], name=op.f("fk_inbox_message_reactions_message_id_inbox_messages"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_inbox_message_reactions_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_inbox_message_reactions")),
        sa.UniqueConstraint("message_id", "user_id", name="uq_inbox_msg_reaction_user"),
    )
    op.create_index(op.f("ix_inbox_message_reactions_message_id"), "inbox_message_reactions", ["message_id"], unique=False)
    op.create_index(op.f("ix_inbox_message_reactions_user_id"), "inbox_message_reactions", ["user_id"], unique=False)

    op.create_table(
        "crew_sprints",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("community_id", sa.String(36), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("goal_type", sa.String(32), nullable=False, server_default=sa.text("'healthy_days'")),
        sa.Column("target_score", sa.Integer(), nullable=False, server_default=sa.text("20")),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("tier_label", sa.String(32), nullable=False, server_default=sa.text("'steady'")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["community_id"], ["communities.id"], name=op.f("fk_crew_sprints_community_id_communities"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_crew_sprints")),
    )
    op.create_index(op.f("ix_crew_sprints_community_id"), "crew_sprints", ["community_id"], unique=False)

    op.create_table(
        "crew_sprint_scores",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("sprint_id", sa.String(36), nullable=False),
        sa.Column("user_id", sa.String(36), nullable=False),
        sa.Column("points", sa.Float(), nullable=False, server_default=sa.text("0.0")),
        sa.Column("healthy_days", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["sprint_id"], ["crew_sprints.id"], name=op.f("fk_crew_sprint_scores_sprint_id_crew_sprints"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_crew_sprint_scores_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_crew_sprint_scores")),
        sa.UniqueConstraint("sprint_id", "user_id", name="uq_crew_sprint_score_user"),
    )
    op.create_index(op.f("ix_crew_sprint_scores_sprint_id"), "crew_sprint_scores", ["sprint_id"], unique=False)
    op.create_index(op.f("ix_crew_sprint_scores_user_id"), "crew_sprint_scores", ["user_id"], unique=False)

    op.create_table(
        "moderation_appeals",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("report_id", sa.String(36), nullable=True),
        sa.Column("appellant_user_id", sa.String(36), nullable=False),
        sa.Column("target_type", sa.String(32), nullable=False),
        sa.Column("target_id", sa.String(36), nullable=False),
        sa.Column("reason", sa.String(500), nullable=False),
        sa.Column("status", sa.String(24), nullable=False, server_default=sa.text("'pending'")),
        sa.Column("reviewer_user_id", sa.String(36), nullable=True),
        sa.Column("resolution_note", sa.String(500), nullable=True),
        sa.Column("sla_due_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["report_id"], ["reports.id"], name=op.f("fk_moderation_appeals_report_id_reports"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["appellant_user_id"], ["users.id"], name=op.f("fk_moderation_appeals_appellant_user_id_users"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewer_user_id"], ["users.id"], name=op.f("fk_moderation_appeals_reviewer_user_id_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_moderation_appeals")),
    )
    op.create_index(op.f("ix_moderation_appeals_report_id"), "moderation_appeals", ["report_id"], unique=False)
    op.create_index(op.f("ix_moderation_appeals_appellant_user_id"), "moderation_appeals", ["appellant_user_id"], unique=False)
    op.create_index(op.f("ix_moderation_appeals_target_id"), "moderation_appeals", ["target_id"], unique=False)

    op.create_table(
        "social_invites",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("creator_user_id", sa.String(36), nullable=False),
        sa.Column("invite_type", sa.String(24), nullable=False, server_default=sa.text("'crew'")),
        sa.Column("target_id", sa.String(36), nullable=True),
        sa.Column("code", sa.String(32), nullable=False),
        sa.Column("max_uses", sa.Integer(), nullable=False, server_default=sa.text("25")),
        sa.Column("uses_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["creator_user_id"], ["users.id"], name=op.f("fk_social_invites_creator_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_social_invites")),
        sa.UniqueConstraint("code", name=op.f("uq_social_invites_code")),
    )
    op.create_index(op.f("ix_social_invites_creator_user_id"), "social_invites", ["creator_user_id"], unique=False)
    op.create_index(op.f("ix_social_invites_target_id"), "social_invites", ["target_id"], unique=False)

    op.create_table(
        "challenge_invites",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("challenge_id", sa.String(36), nullable=False),
        sa.Column("inviter_user_id", sa.String(36), nullable=False),
        sa.Column("invitee_user_id", sa.String(36), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default=sa.text("'pending'")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["challenge_id"], ["challenges.id"], name=op.f("fk_challenge_invites_challenge_id_challenges"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["inviter_user_id"], ["users.id"], name=op.f("fk_challenge_invites_inviter_user_id_users"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["invitee_user_id"], ["users.id"], name=op.f("fk_challenge_invites_invitee_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_challenge_invites")),
        sa.UniqueConstraint("challenge_id", "invitee_user_id", name="uq_challenge_invite_pair"),
    )
    op.create_index(op.f("ix_challenge_invites_challenge_id"), "challenge_invites", ["challenge_id"], unique=False)
    op.create_index(op.f("ix_challenge_invites_inviter_user_id"), "challenge_invites", ["inviter_user_id"], unique=False)
    op.create_index(op.f("ix_challenge_invites_invitee_user_id"), "challenge_invites", ["invitee_user_id"], unique=False)


def upgrade() -> None:
    """Apply Phase 6 Social v2, Crews, Battles, and Moderation schema additions."""
    _alter_phase6_existing_tables()
    _create_phase6_tables()


def downgrade() -> None:
    """Revert Phase 6 Social v2 schema additions cleanly."""
    drop_specs = (
        ("challenge_invites", ("ix_challenge_invites_invitee_user_id", "ix_challenge_invites_inviter_user_id", "ix_challenge_invites_challenge_id")),
        ("social_invites", ("ix_social_invites_target_id", "ix_social_invites_creator_user_id")),
        ("moderation_appeals", ("ix_moderation_appeals_target_id", "ix_moderation_appeals_appellant_user_id", "ix_moderation_appeals_report_id")),
        ("crew_sprint_scores", ("ix_crew_sprint_scores_user_id", "ix_crew_sprint_scores_sprint_id")),
        ("crew_sprints", ("ix_crew_sprints_community_id",)),
        ("inbox_message_reactions", ("ix_inbox_message_reactions_user_id", "ix_inbox_message_reactions_message_id")),
        ("story_views", ("ix_story_views_viewer_user_id", "ix_story_views_story_id")),
        ("user_mutes", ("ix_user_mutes_muted_user_id", "ix_user_mutes_muter_user_id")),
    )
    for tbl, indexes in drop_specs:
        for idx in indexes:
            op.drop_index(op.f(idx), table_name=tbl)
        op.drop_table(tbl)

    for tbl, uq_name, cols in (
        ("challenges", "uq_challenges_invite_code", ("is_template", "handicap_mode", "invite_code", "visibility")),
        ("communities", "uq_communities_invite_code", ("is_official", "invite_code")),
    ):
        with op.batch_alter_table(tbl) as batch_op:
            batch_op.drop_constraint(op.f(uq_name), type_="unique")
            for col in cols:
                batch_op.drop_column(col)
    with op.batch_alter_table("reports") as batch_op:
        batch_op.drop_constraint(op.f("fk_reports_moderator_user_id_users"), type_="foreignkey")
        for col in ("moderator_user_id", "resolution_note", "resolution_action", "resolved_at", "sla_due_at", "priority_tier"):
            batch_op.drop_column(col)
    for tbl, cols in (
        ("post_media", ("status", "duration_seconds", "provider_asset_id", "caption_vtt_key", "thumbnail_key")),
        ("posts", ("updated_at", "wellbeing_score", "is_sample", "blur_preview", "macros_visible")),
        ("follows", ("status",)),
    ):
        with op.batch_alter_table(tbl) as batch_op:
            for col in cols:
                batch_op.drop_column(col)
