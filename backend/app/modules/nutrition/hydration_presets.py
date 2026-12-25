"""Default hydration vessels merged cleanly with user-saved HydrationPreset records."""

from collections.abc import Mapping
from typing import Any, Final

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.modules.fitness.models_recovery import HydrationPreset
from app.modules.identity.consents import require_health_consent
from app.modules.nutrition.hydration_beverages import BEVERAGE_CATALOG


def _default_item(pid: str, label: str, volume_ml: int) -> dict[str, Any]:
    return {
        "id": pid,
        "label": label,
        "volume_ml": volume_ml,
        "beverage_type": "water",
        "is_default": True,
        "is_custom": False,
        "updated_at": None,
    }


DEFAULT_HYDRATION_PRESETS: Final[tuple[dict[str, Any], ...]] = (
    _default_item("default_glass_250", "Glass 250 mL", 250),
    _default_item("default_bottle_500", "Bottle 500 mL", 500),
    _default_item("default_sipper_750", "Sipper 750 mL", 750),
)


def _serialize_preset(row: HydrationPreset) -> dict[str, Any]:
    return {
        "id": row.id,
        "label": row.label,
        "volume_ml": row.volume_ml,
        "beverage_type": row.beverage_type,
        "is_default": row.is_default,
        "is_custom": True,
        "updated_at": format_utc_iso(row.updated_at),
    }


def list_hydration_presets(db: Session, user_id: str) -> list[dict[str, Any]]:
    """Return canonical default vessels merged cleanly with user-saved bottle presets."""
    rows = db.scalars(
        select(HydrationPreset)
        .where(HydrationPreset.user_id == user_id)
        .order_by(HydrationPreset.volume_ml.asc(), HydrationPreset.label.asc())
    ).all()
    custom_labels = {row.label.strip().lower() for row in rows}
    merged = [
        dict(item) for item in DEFAULT_HYDRATION_PRESETS if item["label"].strip().lower() not in custom_labels
    ]
    merged.extend(_serialize_preset(row) for row in rows)
    return merged


def upsert_hydration_preset(
    db: Session, user_id: str, payload: BaseModel | Mapping[str, Any]
) -> dict[str, Any]:
    """Create or update a user's quick-log bottle/vessel preset."""
    require_health_consent(db, user_id)
    data = payload.model_dump() if isinstance(payload, BaseModel) else dict(payload)
    preset_id = data.get("id")
    label = str(data.get("label", "")).strip()
    volume_ml = int(data.get("volume_ml", 0))
    bev_type = str(data.get("beverage_type") or "water").strip().lower()
    is_default = bool(data.get("is_default", False))

    if not label or len(label) > 80:
        raise VitalAppError(status_code=422, error_code="invalid_preset_label", title="Invalid Preset Label", detail="Preset label must be 1-80 characters.")
    if not (25 <= volume_ml <= 3000):
        raise VitalAppError(status_code=422, error_code="invalid_preset_volume", title="Invalid Preset Volume", detail="Preset volume_ml must be 25-3000 mL.")
    if bev_type not in BEVERAGE_CATALOG:
        raise VitalAppError(status_code=400, error_code="unsupported_beverage_type", title="Unsupported Beverage Type", detail=f"Unsupported beverage_type: {bev_type!r}.")

    row: HydrationPreset | None = None
    if isinstance(preset_id, str) and preset_id and not preset_id.startswith("default_"):
        row = db.get(HydrationPreset, preset_id)
        if row is None or row.user_id != user_id:
            raise VitalAppError(status_code=404, error_code="hydration_preset_not_found", title="Hydration Preset Not Found", detail="Hydration preset not found.")
    else:
        row = db.scalar(
            select(HydrationPreset).where(
                HydrationPreset.user_id == user_id, func.lower(HydrationPreset.label) == label.lower()
            )
        )

    if is_default:
        for other in db.scalars(
            select(HydrationPreset).where(HydrationPreset.user_id == user_id, HydrationPreset.is_default.is_(True))
        ).all():
            other.is_default = False

    now = utcnow()
    if row is None:
        row = HydrationPreset(
            user_id=user_id, label=label, volume_ml=volume_ml, beverage_type=bev_type, is_default=is_default, updated_at=now
        )
        db.add(row)
    else:
        row.label, row.volume_ml, row.beverage_type, row.is_default, row.updated_at = label, volume_ml, bev_type, is_default, now

    db.commit()
    db.refresh(row)
    return {"preset": _serialize_preset(row), "presets": list_hydration_presets(db, user_id)}


def delete_hydration_preset(db: Session, user_id: str, preset_id: str) -> dict[str, Any]:
    """Delete an owner-scoped HydrationPreset record."""
    require_health_consent(db, user_id)
    row = db.get(HydrationPreset, preset_id)
    if row is None or row.user_id != user_id:
        raise VitalAppError(status_code=404, error_code="hydration_preset_not_found", title="Hydration Preset Not Found", detail="Hydration preset not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": preset_id, "presets": list_hydration_presets(db, user_id)}
