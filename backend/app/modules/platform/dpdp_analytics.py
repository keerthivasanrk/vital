"""DPDP Act 2023 portable export and cascading erasure for pseudonymous Phase 10 analytics."""

from typing import Any, TypedDict

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso
from app.core.encryption import pseudonymize_user_id
from app.modules.platform.models_analytics import TelemetryEvent, WellbeingPulse


class TelemetryEventExportItem(TypedDict):
    """Typed DPDP export row for a pseudonymous TelemetryEvent."""

    id: str
    pseudonymous_user_id: str
    event_name: str
    app_version: str
    locale: str
    plan_tier: str
    duration_ms: int | None
    properties_json: dict[str, Any]
    created_at: str | None


class WellbeingPulseExportItem(TypedDict):
    """Typed DPDP export row for an opt-in WellbeingPulse."""

    id: str
    pseudonymous_user_id: str
    energy_score: int
    calmness_score: int
    locale: str
    local_date: str
    created_at: str | None


class AnalyticsExportSections(TypedDict):
    """Typed DPDP export bundle sections for Phase 10 pseudonymous analytics."""

    telemetry_events: list[TelemetryEventExportItem]
    wellbeing_pulses: list[WellbeingPulseExportItem]


def export_user_analytics_sections(db: Session, user_id: str) -> AnalyticsExportSections:
    """Resolve pseudonymous telemetry and wellbeing pulse rows owned by user_id for DPDP export."""
    pseudo_id = pseudonymize_user_id(user_id)
    telemetry_rows = db.scalars(
        select(TelemetryEvent)
        .where(TelemetryEvent.pseudonymous_user_id == pseudo_id)
        .order_by(TelemetryEvent.created_at.asc(), TelemetryEvent.id.asc())
    ).all()
    pulse_rows = db.scalars(
        select(WellbeingPulse)
        .where(WellbeingPulse.pseudonymous_user_id == pseudo_id)
        .order_by(WellbeingPulse.created_at.asc(), WellbeingPulse.id.asc())
    ).all()

    return {
        "telemetry_events": [
            {
                "id": ev.id,
                "pseudonymous_user_id": ev.pseudonymous_user_id,
                "event_name": ev.event_name,
                "app_version": ev.app_version,
                "locale": ev.locale,
                "plan_tier": ev.plan_tier,
                "duration_ms": ev.duration_ms,
                "properties_json": ev.properties_json,
                "created_at": format_utc_iso(ev.created_at),
            }
            for ev in telemetry_rows
        ],
        "wellbeing_pulses": [
            {
                "id": pulse.id,
                "pseudonymous_user_id": pulse.pseudonymous_user_id,
                "energy_score": pulse.energy_score,
                "calmness_score": pulse.calmness_score,
                "locale": pulse.locale,
                "local_date": pulse.local_date,
                "created_at": format_utc_iso(pulse.created_at),
            }
            for pulse in pulse_rows
        ],
    }


def erase_user_analytics_data(db: Session, user_id: str) -> int:
    """Delete all pseudonymous TelemetryEvent and WellbeingPulse rows for user_id."""
    pseudo_id = pseudonymize_user_id(user_id)
    purged = 0
    for model in (TelemetryEvent, WellbeingPulse):
        res = db.execute(delete(model).where(model.pseudonymous_user_id == pseudo_id))
        purged += int(res.rowcount or 0)
    return purged
