"""phase10_analytics_launch_hardening

Revision ID: d9a3e5f1b208
Revises: c4f8a2d9e607
Create Date: 2026-12-29 14:30:00.000000
"""

from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa
from alembic import op
from sqlalchemy import Text
from sqlalchemy.dialects import postgresql

revision: str = "d9a3e5f1b208"
down_revision: str | Sequence[str] | None = "c4f8a2d9e607"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _col(name: str, col_type: Any, *, nullable: bool = False) -> sa.Column[Any]:
    return sa.Column(name, col_type, nullable=nullable)


def _tbl(
    name: str,
    cols: list[sa.Column[Any]],
    *,
    uqs: tuple[tuple[str, tuple[str, ...]], ...] = (),
    idx: tuple[str, ...] = (),
) -> None:
    constraints: list[Any] = [sa.PrimaryKeyConstraint("id", name=op.f(f"pk_{name}"))]
    for uq_name, uq_cols in uqs:
        constraints.append(sa.UniqueConstraint(*uq_cols, name=uq_name))
    op.create_table(name, _col("id", sa.String(36)), *cols, *constraints)
    for col_name in idx:
        op.create_index(op.f(f"ix_{name}_{col_name}"), name, [col_name], unique=False)


def upgrade() -> None:
    """Create Phase 10 pseudonymous telemetry, wellbeing pulse, and staged rollout tables."""
    jv = sa.JSON().with_variant(postgresql.JSONB(astext_type=Text()), "postgresql")
    dt = sa.DateTime(timezone=True)
    s, i, fl = sa.String, sa.Integer, sa.Float

    _tbl(
        "telemetry_events",
        [
            _col("pseudonymous_user_id", s(64)),
            _col("event_name", s(80)),
            _col("app_version", s(32)),
            _col("locale", s(16)),
            _col("plan_tier", s(24)),
            _col("duration_ms", i(), nullable=True),
            _col("properties_json", jv),
            _col("created_at", dt),
        ],
        idx=("pseudonymous_user_id", "event_name", "created_at"),
    )
    _tbl(
        "wellbeing_pulses",
        [
            _col("pseudonymous_user_id", s(64)),
            _col("energy_score", i()),
            _col("calmness_score", i()),
            _col("locale", s(16)),
            _col("local_date", s(10)),
            _col("created_at", dt),
        ],
        idx=("pseudonymous_user_id", "created_at"),
    )
    _tbl(
        "release_rollouts",
        [
            _col("version", s(32)),
            _col("channel", s(24)),
            _col("rollout_pct", i()),
            _col("crash_free_rate_pct", fl()),
            _col("p95_read_ms", fl()),
            _col("p95_write_ms", fl()),
            _col("status", s(24)),
            _col("halt_reason", sa.Text(), nullable=True),
            _col("updated_by", s(36), nullable=True),
            _col("created_at", dt),
            _col("updated_at", dt),
        ],
        uqs=(("uq_release_rollout_version_channel", ("version", "channel")),),
    )


def downgrade() -> None:
    """Revert Phase 10 telemetry, wellbeing pulse, and staged rollout tables."""
    op.drop_table("release_rollouts")
    for tbl, indexes in (
        ("wellbeing_pulses", ("ix_wellbeing_pulses_created_at", "ix_wellbeing_pulses_pseudonymous_user_id")),
        (
            "telemetry_events",
            (
                "ix_telemetry_events_created_at",
                "ix_telemetry_events_event_name",
                "ix_telemetry_events_pseudonymous_user_id",
            ),
        ),
    ):
        for idx in indexes:
            op.drop_index(op.f(idx), table_name=tbl)
        op.drop_table(tbl)
