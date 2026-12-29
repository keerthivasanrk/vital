"""phase9_account_security_privacy

Revision ID: c4f8a2d9e607
Revises: b7d3e9a1c405
Create Date: 2026-12-29 06:00:00.000000
"""

from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa
from alembic import op
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

revision: str = "c4f8a2d9e607"
down_revision: str | Sequence[str] | None = "b7d3e9a1c405"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _col(name: str, col_type: Any, *, nullable: bool = False) -> sa.Column[Any]:
    return sa.Column(name, col_type, nullable=nullable)


def _fk(tbl: str, col: str, ref: str, ondelete: str = "CASCADE") -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint(
        [col], [ref], name=op.f(f"fk_{tbl}_{col}_{ref.split('.')[0]}"), ondelete=ondelete
    )


def _tbl(
    name: str,
    cols: list[sa.Column[Any]],
    *,
    fks: tuple[sa.ForeignKeyConstraint, ...] = (),
    uqs: tuple[str | tuple[str, tuple[str, ...]], ...] = (),
    idx: tuple[str, ...] = (),
) -> None:
    constraints: list[Any] = [*fks, sa.PrimaryKeyConstraint("id", name=op.f(f"pk_{name}"))]
    for uq in uqs:
        if isinstance(uq, str):
            constraints.append(sa.UniqueConstraint(uq, name=op.f(f"uq_{name}_{uq}")))
        else:
            constraints.append(sa.UniqueConstraint(*uq[1], name=uq[0]))
    op.create_table(name, _col("id", sa.String(36)), *cols, *constraints)
    for col_name in idx:
        op.create_index(op.f(f"ix_{name}_{col_name}"), name, [col_name], unique=False)


def _alter_phase9_existing_tables() -> None:
    dt, s = sa.DateTime(timezone=True), sa.String
    with op.batch_alter_table("users") as b_op:
        for c in (
            sa.Column("auth_provider", s(24), nullable=False, server_default=sa.text("'local'")),
            sa.Column("external_subject_id", s(128), nullable=True),
            sa.Column("failed_login_attempts", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("locked_until", dt, nullable=True),
            sa.Column("last_login_at", dt, nullable=True),
        ):
            b_op.add_column(c)
        b_op.create_index(op.f("ix_users_external_subject_id"), ["external_subject_id"], unique=False)

    with op.batch_alter_table("refresh_tokens") as b_op:
        for c in (
            sa.Column("session_label", s(80), nullable=False, server_default=sa.text("'VITAL Session'")),
            sa.Column("platform", s(24), nullable=False, server_default=sa.text("'api'")),
            sa.Column("ip_prefix", s(48), nullable=True),
            sa.Column("user_agent_hash", s(64), nullable=True),
            sa.Column("last_used_at", dt, nullable=True),
        ):
            b_op.add_column(c)

    with op.batch_alter_table("user_devices") as b_op:
        for c in (
            sa.Column("device_fingerprint_hash", s(64), nullable=True),
            sa.Column("biometric_app_lock_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("is_revoked", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("revoked_at", dt, nullable=True),
        ):
            b_op.add_column(c)

    with op.batch_alter_table("data_export_jobs") as b_op:
        for c in (
            sa.Column("export_format", s(24), nullable=False, server_default=sa.text("'json_csv'")),
            sa.Column("file_storage_key", s(255), nullable=True),
            sa.Column("download_expires_at", dt, nullable=True),
            sa.Column("completed_at", dt, nullable=True),
            sa.Column("error_message", sa.Text(), nullable=True),
        ):
            b_op.add_column(c)

    with op.batch_alter_table("account_deletion_jobs") as b_op:
        for c in (
            sa.Column("scheduled_purge_at", dt, nullable=True),
            sa.Column("cancelled_at", dt, nullable=True),
            sa.Column("purged_at", dt, nullable=True),
            sa.Column("storage_objects_deleted", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("derived_records_purged", sa.Integer(), nullable=False, server_default=sa.text("0")),
            sa.Column("step_up_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
        ):
            b_op.add_column(c)


def _create_phase9_security_tables(jv: Any, dt: Any, i: Any, s: Any) -> None:
    _tbl(
        "user_mfa_factors",
        [
            _col("user_id", s(36)),
            _col("factor_type", s(24)),
            _col("secret_encrypted", sa.Text()),
            _col("backup_codes_hash_json", jv),
            _col("verified_at", dt, nullable=True),
            _col("last_used_counter", i(), nullable=True),
            _col("created_at", dt),
            _col("updated_at", dt),
        ],
        fks=(_fk("user_mfa_factors", "user_id", "users.id"),),
        uqs=(("uq_user_mfa_factor", ("user_id", "factor_type")),),
        idx=("user_id",),
    )
    _tbl(
        "user_passkeys",
        [
            _col("user_id", s(36)),
            _col("credential_id", s(255)),
            _col("public_key_b64", sa.Text()),
            _col("sign_count", i()),
            _col("aaguid", s(64), nullable=True),
            _col("transports_json", jv),
            _col("device_label", s(80)),
            _col("last_used_at", dt, nullable=True),
            _col("created_at", dt),
        ],
        fks=(_fk("user_passkeys", "user_id", "users.id"),),
        uqs=("credential_id",),
        idx=("user_id",),
    )
    _tbl(
        "auth_challenges",
        [
            _col("user_id", s(36), nullable=True),
            _col("challenge_type", s(32)),
            _col("challenge_hash", s(128)),
            _col("target_identifier", s(255), nullable=True),
            _col("payload_json", jv),
            _col("expires_at", dt),
            _col("consumed_at", dt, nullable=True),
            _col("created_at", dt),
        ],
        fks=(_fk("auth_challenges", "user_id", "users.id"),),
        uqs=("challenge_hash",),
        idx=("user_id",),
    )


def upgrade() -> None:
    """Apply Phase 9 Account Centre security, MFA, passkey, challenge, and DPDP job fields."""
    jv = sa.JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")
    dt = sa.DateTime(timezone=True)
    _alter_phase9_existing_tables()
    _create_phase9_security_tables(jv, dt, sa.Integer, sa.String)


def downgrade() -> None:
    """Revert Phase 9 Account Centre security and DPDP lifecycle schema additions."""
    for tbl, indexes in (
        ("auth_challenges", ("ix_auth_challenges_user_id",)),
        ("user_passkeys", ("ix_user_passkeys_user_id",)),
        ("user_mfa_factors", ("ix_user_mfa_factors_user_id",)),
    ):
        for idx in indexes:
            op.drop_index(op.f(idx), table_name=tbl)
        op.drop_table(tbl)

    drop_cols: tuple[tuple[str, tuple[str, ...], tuple[str, ...]], ...] = (
        (
            "account_deletion_jobs",
            (),
            ("step_up_verified", "derived_records_purged", "storage_objects_deleted", "purged_at", "cancelled_at", "scheduled_purge_at"),
        ),
        (
            "data_export_jobs",
            (),
            ("error_message", "completed_at", "download_expires_at", "file_storage_key", "export_format"),
        ),
        (
            "user_devices",
            (),
            ("revoked_at", "is_revoked", "biometric_app_lock_enabled", "device_fingerprint_hash"),
        ),
        (
            "refresh_tokens",
            (),
            ("last_used_at", "user_agent_hash", "ip_prefix", "platform", "session_label"),
        ),
        (
            "users",
            ("ix_users_external_subject_id",),
            ("last_login_at", "locked_until", "failed_login_attempts", "external_subject_id", "auth_provider"),
        ),
    )
    for tbl, idxs, cols in drop_cols:
        with op.batch_alter_table(tbl) as b_op:
            for idx in idxs:
                b_op.drop_index(op.f(idx))
            for col in cols:
                b_op.drop_column(col)
