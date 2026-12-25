"""My Bowls household utensil preset management (defaults merged with user overrides)."""

from collections.abc import Mapping, Sequence
from typing import Any

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import format_utc_iso, utcnow
from app.core.errors import VitalAppError
from app.modules.identity.consents import require_health_consent
from app.modules.nutrition.densities import HOUSEHOLD_UTENSIL_PRESETS
from app.modules.nutrition.models import UserUtensilPreset

_DEFAULT_UTENSIL_LABELS: dict[str, str] = {
    "small_katori": "Small Katori",
    "medium_bowl": "Medium Bowl",
    "large_bowl": "Large Bowl",
    "cup": "Cup",
    "glass": "Glass",
    "tbsp": "Tablespoon (tbsp)",
    "tsp": "Teaspoon (tsp)",
    "standard_plate_portion": "Standard Plate Portion",
}


def _normalize_key(raw: str) -> str:
    return "_".join(raw.strip().lower().replace("-", " ").split())


def _default_label(key: str) -> str:
    return _DEFAULT_UTENSIL_LABELS.get(key, key.replace("_", " ").title())


def get_user_utensil_volumes(db: Session, user_id: str) -> dict[str, float]:
    """Return canonical utensil key -> volume_ml map combining defaults and user overrides."""
    volumes = dict(HOUSEHOLD_UTENSIL_PRESETS)
    rows = db.scalars(
        select(UserUtensilPreset).where(UserUtensilPreset.user_id == user_id)
    ).all()
    for row in rows:
        if row.volume_ml > 0:
            volumes[_normalize_key(row.utensil_key)] = float(row.volume_ml)
    return volumes


def get_user_utensils(db: Session, user_id: str) -> dict[str, Any]:
    """Return user-calibrated household utensil presets merged with canonical defaults."""
    rows = db.scalars(
        select(UserUtensilPreset)
        .where(UserUtensilPreset.user_id == user_id)
        .order_by(UserUtensilPreset.utensil_key.asc())
    ).all()
    by_key = {_normalize_key(r.utensil_key): r for r in rows}

    presets: list[dict[str, Any]] = []
    volumes_ml: dict[str, float] = {}

    for key, default_ml in HOUSEHOLD_UTENSIL_PRESETS.items():
        custom = by_key.get(key)
        vol = float(custom.volume_ml) if custom is not None else float(default_ml)
        volumes_ml[key] = vol
        presets.append(
            {
                "utensil_key": key,
                "label": custom.label if custom is not None else _default_label(key),
                "volume_ml": vol,
                "is_default": custom.is_default if custom is not None else True,
                "is_customized": custom is not None,
                "updated_at": format_utc_iso(custom.updated_at) if custom is not None else None,
            }
        )

    for key, custom in sorted(by_key.items()):
        if key in HOUSEHOLD_UTENSIL_PRESETS:
            continue
        vol = float(custom.volume_ml)
        volumes_ml[key] = vol
        presets.append(
            {
                "utensil_key": key,
                "label": custom.label,
                "volume_ml": vol,
                "is_default": custom.is_default,
                "is_customized": True,
                "updated_at": format_utc_iso(custom.updated_at),
            }
        )

    return {"presets": presets, "volumes_ml": volumes_ml}


def _coerce_preset_items(
    presets: Sequence[BaseModel | Mapping[str, Any]] | Mapping[str, float],
) -> list[tuple[str, str | None, float, bool | None]]:
    if isinstance(presets, Mapping):
        return [(str(k), None, float(v), None) for k, v in presets.items()]
    parsed: list[tuple[str, str | None, float, bool | None]] = []
    for item in presets:
        if isinstance(item, BaseModel):
            data = item.model_dump()
        elif isinstance(item, Mapping):
            data = dict(item)
        else:
            raise VitalAppError(
                status_code=422,
                error_code="invalid_utensil_preset",
                title="Invalid Utensil Preset",
                detail="Each utensil preset must be a mapping or schema model.",
            )
        raw_key = str(data.get("utensil_key", ""))
        vol = float(data.get("volume_ml", 0))
        label = data.get("label")
        is_def = data.get("is_default")
        parsed.append((raw_key, str(label) if label else None, vol, is_def))
    return parsed


def upsert_user_utensils(
    db: Session,
    user_id: str,
    presets: Sequence[BaseModel | Mapping[str, Any]] | Mapping[str, float],
) -> dict[str, Any]:
    """Validate (0 < volume_ml <= 5000) and persist user-calibrated household utensil presets."""
    require_health_consent(db, user_id)
    parsed = _coerce_preset_items(presets)
    if not parsed:
        raise VitalAppError(
            status_code=422,
            error_code="empty_utensil_presets",
            title="Empty Utensil Presets",
            detail="At least one utensil preset is required.",
        )

    existing = {
        _normalize_key(r.utensil_key): r
        for r in db.scalars(
            select(UserUtensilPreset).where(UserUtensilPreset.user_id == user_id)
        ).all()
    }
    now = utcnow()
    for raw_key, label, vol, is_def in parsed:
        key = _normalize_key(raw_key)
        if not key:
            raise VitalAppError(
                status_code=422,
                error_code="invalid_utensil_key",
                title="Invalid Utensil Key",
                detail="utensil_key cannot be empty.",
            )
        if vol <= 0 or vol > 5000:
            raise VitalAppError(
                status_code=422,
                error_code="invalid_utensil_volume",
                title="Invalid Utensil Volume",
                detail=f"Utensil '{key}' volume_ml must be > 0 and <= 5000.",
            )
        resolved_label = (label or "").strip() or _default_label(key)
        resolved_default = (
            bool(is_def) if is_def is not None else (key in HOUSEHOLD_UTENSIL_PRESETS)
        )
        row = existing.get(key)
        if row is None:
            row = UserUtensilPreset(
                user_id=user_id,
                utensil_key=key,
                label=resolved_label,
                volume_ml=round(vol, 2),
                is_default=resolved_default,
                updated_at=now,
            )
            db.add(row)
            existing[key] = row
        else:
            row.label = resolved_label
            row.volume_ml = round(vol, 2)
            row.is_default = resolved_default
            row.updated_at = now

    db.commit()
    return get_user_utensils(db, user_id)
