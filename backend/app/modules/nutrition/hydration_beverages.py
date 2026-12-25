"""Maughan 2016 BHI-informed beverage catalog and deterministic hydration math."""

from collections.abc import Mapping
from typing import Any, Final, Literal

from app.core.errors import VitalAppError

HydrationBeverageType = Literal[
    "water", "ors_electrolyte", "coconut_water", "milk", "buttermilk", "tea", "coffee", "custom"
]
BEVERAGE_REFERENCE_ML: Final[int] = 250


def _bev(key: str, label: str, factor: float, na: float, k: float) -> dict[str, Any]:
    return {
        "key": key,
        "label": label,
        "factor": factor,
        "sodium_mg": na,
        "potassium_mg": k,
        "reference_ml": BEVERAGE_REFERENCE_ML,
    }


BEVERAGE_CATALOG: Final[dict[str, dict[str, Any]]] = {
    "water": _bev("water", "Water", 1.0, 0.0, 0.0),
    "ors_electrolyte": _bev("ors_electrolyte", "ORS / Electrolyte Drink", 1.15, 245.0, 78.0),
    "coconut_water": _bev("coconut_water", "Coconut Water", 1.10, 35.0, 420.0),
    "milk": _bev("milk", "Milk", 1.10, 100.0, 350.0),
    "buttermilk": _bev("buttermilk", "Buttermilk / Chaas", 1.05, 140.0, 290.0),
    "tea": _bev("tea", "Tea", 0.92, 0.0, 50.0),
    "coffee": _bev("coffee", "Coffee", 0.90, 0.0, 95.0),
    "custom": _bev("custom", "Custom Beverage", 1.0, 0.0, 0.0),
}


def serialize_beverage_catalog() -> dict[str, dict[str, Any]]:
    """Return a clean copy of the Maughan 2016 BHI-informed beverage catalog."""
    return {key: dict(spec) for key, spec in BEVERAGE_CATALOG.items()}


def resolve_beverage_hydration(
    amount_ml: int,
    beverage_type: str | None = "water",
    custom_factor: float | None = None,
    electrolytes_override: Mapping[str, Any] | None = None,
) -> tuple[str, float, int, dict[str, float]]:
    """Deterministically resolve BHI hydration factor, effective mL, and electrolytes."""
    if amount_ml <= 0:
        raise VitalAppError(
            status_code=400,
            error_code="invalid_hydration_amount",
            title="Invalid Hydration Volume",
            detail="amount_ml must be greater than zero.",
        )

    bev_key = (beverage_type or "water").strip().lower()
    spec = BEVERAGE_CATALOG.get(bev_key)
    if spec is None:
        raise VitalAppError(
            status_code=400,
            error_code="unsupported_beverage_type",
            title="Unsupported Beverage Type",
            detail=f"Unsupported beverage_type: {beverage_type!r}.",
        )

    if custom_factor is not None:
        factor_val = float(custom_factor)
        if not (0.5 <= factor_val <= 1.5):
            raise VitalAppError(
                status_code=400,
                error_code="invalid_hydration_factor",
                title="Invalid Hydration Factor",
                detail="hydration_factor must be between 0.5 and 1.5.",
            )
        factor = round(factor_val, 3)
    else:
        factor = float(spec["factor"])

    effective_ml = round(amount_ml * factor)
    scale = amount_ml / float(BEVERAGE_REFERENCE_ML)
    electrolytes: dict[str, float] = {
        "sodium_mg": round(float(spec["sodium_mg"]) * scale, 1),
        "potassium_mg": round(float(spec["potassium_mg"]) * scale, 1),
    }

    if electrolytes_override:
        for k, raw_val in electrolytes_override.items():
            if raw_val is None:
                continue
            val = float(raw_val)
            if val < 0:
                raise VitalAppError(
                    status_code=400,
                    error_code="invalid_electrolyte_value",
                    title="Invalid Electrolyte Value",
                    detail=f"Electrolyte '{k}' cannot be negative.",
                )
            electrolytes[str(k)] = round(val, 1)

    return bev_key, factor, effective_ml, electrolytes
