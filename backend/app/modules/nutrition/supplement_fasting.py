"""Supplement TUL validation, cultural fasting mode, and neutral alcohol logging."""

from typing import Any, Final

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import format_utc_iso, user_local_day_bounds
from app.modules.identity.consents import require_health_consent
from app.modules.identity.models import User, UserProfile
from app.modules.nutrition.meal_summary_nutrients import build_daily_nutrient_report
from app.modules.nutrition.models import Meal, SupplementAndFastingLog
from app.modules.nutrition.nutrient_specs import MICRONUTRIENT_TUL, NUTRIENT_SPEC_BY_KEY
from app.modules.nutrition.schemas_planner import SupplementFastingLogRequest

_ETHANOL_DENSITY_G_PER_ML: Final[float] = 0.789
_STANDARD_DRINK_ETHANOL_G: Final[float] = 10.0
_ETHANOL_KCAL_PER_G: Final[float] = 7.0
_ALCOHOL_HYDRATION_NOTE: Final[str] = (
    "Alcohol has a mild diuretic effect; pairing each drink with a glass of water (~250 mL) supports hydration balance."
)

_SUPPLEMENT_KEY_ALIASES: Final[tuple[tuple[str, str], ...]] = (
    ("iron", "iron_mg"),
    ("calcium", "calcium_mg"),
    ("zinc", "zinc_mg"),
    ("magnesium", "magnesium_mg"),
    ("folate", "folate_mcg"),
    ("folic", "folate_mcg"),
    ("vitamin d", "vitamin_d_mcg"),
    ("vit d", "vitamin_d_mcg"),
    ("vitamin c", "vitamin_c_mg"),
    ("vitamin a", "vitamin_a_mcg"),
    ("vitamin b6", "vitamin_b6_mg"),
)


def _user_timezone(db: Session, user_id: str) -> str:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
    return profile.timezone if profile else "Asia/Kolkata"


def _infer_supplement_nutrients(payload: SupplementFastingLogRequest) -> dict[str, float]:
    if payload.nutrients_json:
        return {k: float(v) for k, v in payload.nutrients_json.items() if v is not None and v >= 0}
    if payload.dose_value is None:
        return {}
    name_low = payload.name.strip().lower()
    unit_low = (payload.dose_unit or "").strip().lower()
    for substr, key in _SUPPLEMENT_KEY_ALIASES:
        if substr in name_low:
            val = float(payload.dose_value)
            if key == "vitamin_d_mcg" and unit_low == "iu":
                val = round(val / 40.0, 3)
            elif key.endswith("_mg") and unit_low in {"mcg", "ug"}:
                val = round(val / 1000.0, 3)
            elif key.endswith("_mcg") and unit_low == "mg":
                val = round(val * 1000.0, 3)
            return {key: val}
    return {}


def _check_supplement_tul_warnings(
    db: Session, *, user: User, tz_name: str, entered: dict[str, float]
) -> str | None:
    _, start_dt, end_dt = user_local_day_bounds(tz_name)
    meals = db.scalars(
        select(Meal)
        .options(selectinload(Meal.items))
        .where(Meal.user_id == user.id, Meal.logged_at >= start_dt, Meal.logged_at <= end_dt)
    ).all()
    supp_logs = db.scalars(
        select(SupplementAndFastingLog).where(
            SupplementAndFastingLog.user_id == user.id,
            SupplementAndFastingLog.entry_kind == "supplement",
            SupplementAndFastingLog.logged_at >= start_dt,
            SupplementAndFastingLog.logged_at <= end_dt,
        )
    ).all()

    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    report, _, _ = build_daily_nutrient_report(
        db,
        meals=meals,
        supp_fast_logs=supp_logs,
        targets={},
        biological_sex=profile.biological_sex if profile else None,
    )
    existing_supp_totals: dict[str, float] = {}
    for row in supp_logs:
        for k, v in (row.nutrients_json or {}).items():
            if v is not None:
                existing_supp_totals[k] = existing_supp_totals.get(k, 0.0) + float(v)

    warnings: list[str] = []
    supp_mg_ul = MICRONUTRIENT_TUL["magnesium_supplement_mg"]
    if "magnesium_mg" in entered:
        total_supp_mg = existing_supp_totals.get("magnesium_mg", 0.0) + entered["magnesium_mg"]
        if total_supp_mg > supp_mg_ul:
            warnings.append(
                f"Combined supplemental magnesium ({total_supp_mg:g} mg) exceeds the adult supplement TUL ({supp_mg_ul:g} mg)."
            )

    for key, val in entered.items():
        if key == "magnesium_mg":
            continue
        tul = MICRONUTRIENT_TUL.get(key)
        if tul is None:
            continue
        entry = report.by_key.get(key)
        prior = (
            float(entry.consumed)
            if entry and entry.consumed is not None
            else existing_supp_totals.get(key, 0.0)
        )
        combined = round(prior + val, 2)
        spec = NUTRIENT_SPEC_BY_KEY.get(key)
        label = spec[1] if spec else key
        unit = spec[3] if spec else ""
        if val > tul or combined > tul:
            warnings.append(
                f"Daily {label} total ({combined:g} {unit}) exceeds the adult Tolerable Upper Limit ({tul:g} {unit})."
            )

    return " ".join(warnings) if warnings else None


def _compute_alcohol_metrics(payload: SupplementFastingLogRequest) -> tuple[float, float, float]:
    unit_low = (payload.dose_unit or "").strip().lower()
    if payload.ethanol_g is not None:
        ethanol_g = float(payload.ethanol_g)
        drinks = float(payload.standard_drinks or (ethanol_g / _STANDARD_DRINK_ETHANOL_G))
    elif payload.standard_drinks is not None:
        drinks = float(payload.standard_drinks)
        ethanol_g = drinks * _STANDARD_DRINK_ETHANOL_G
    elif payload.volume_ml is not None:
        abv = float(payload.abv_pct or 5.0)
        ethanol_g = float(payload.volume_ml) * (abv / 100.0) * _ETHANOL_DENSITY_G_PER_ML
        drinks = ethanol_g / _STANDARD_DRINK_ETHANOL_G
    elif payload.dose_value is not None and unit_low in {"ml", "milliliter", "milliliters"}:
        abv = float(payload.abv_pct or 5.0)
        ethanol_g = float(payload.dose_value) * (abv / 100.0) * _ETHANOL_DENSITY_G_PER_ML
        drinks = ethanol_g / _STANDARD_DRINK_ETHANOL_G
    elif payload.dose_value is not None and unit_low in {"g", "gm", "gms", "gram", "grams"}:
        ethanol_g = float(payload.dose_value)
        drinks = ethanol_g / _STANDARD_DRINK_ETHANOL_G
    elif payload.dose_value is not None:
        drinks = float(payload.dose_value)
        ethanol_g = drinks * _STANDARD_DRINK_ETHANOL_G
    else:
        drinks, ethanol_g = 1.0, _STANDARD_DRINK_ETHANOL_G

    ethanol_g = round(ethanol_g, 2)
    drinks = round(drinks, 2)
    return drinks, ethanol_g, round(ethanol_g * _ETHANOL_KCAL_PER_G, 1)


def _serialize_log(row: SupplementAndFastingLog) -> dict[str, Any]:
    nutr = dict(row.nutrients_json or {})
    out: dict[str, Any] = {
        "id": row.id,
        "entry_kind": row.entry_kind,
        "name": row.name,
        "dose_value": row.dose_value,
        "dose_unit": row.dose_unit,
        "nutrients_json": nutr,
        "tul_warning": row.tul_warning,
        "logged_at": format_utc_iso(row.logged_at),
    }
    if row.entry_kind == "fasting":
        out["is_fasting_day"] = True
        out["metadata"] = {"is_fasting_day": True, "fasting_mode": row.name}
        out["fasting_note"] = f"Fasting day logged ({row.name}); meal suggestions adapt respectfully."
    elif row.entry_kind == "alcohol":
        ethanol_g = float(nutr.get("ethanol_g", 10.0))
        out["standard_drinks"] = float(
            nutr.get("standard_drinks", round(ethanol_g / _STANDARD_DRINK_ETHANOL_G, 2))
        )
        out["ethanol_g"] = ethanol_g
        out["ethanol_kcal"] = float(
            nutr.get("energy_kcal", round(ethanol_g * _ETHANOL_KCAL_PER_G, 1))
        )
        out["hydration_note"] = _ALCOHOL_HYDRATION_NOTE
    return out


def list_supplement_fasting_logs(db: Session, user: User) -> dict[str, Any]:
    """List user's supplement, fasting, and alcohol logs with today's fasting status."""
    _, start_dt, end_dt = user_local_day_bounds(_user_timezone(db, user.id))
    rows = db.scalars(
        select(SupplementAndFastingLog)
        .where(SupplementAndFastingLog.user_id == user.id)
        .order_by(SupplementAndFastingLog.logged_at.desc())
        .limit(100)
    ).all()
    today_rows = db.scalars(
        select(SupplementAndFastingLog).where(
            SupplementAndFastingLog.user_id == user.id,
            SupplementAndFastingLog.logged_at >= start_dt,
            SupplementAndFastingLog.logged_at <= end_dt,
        )
    ).all()
    return {
        "items": [_serialize_log(r) for r in rows],
        "fasting_today": any(r.entry_kind == "fasting" for r in today_rows),
        "has_tul_warnings": any(
            bool(r.tul_warning) for r in today_rows if r.entry_kind == "supplement"
        ),
    }


def log_supplement_fasting(
    db: Session, user: User, payload: SupplementFastingLogRequest
) -> dict[str, Any]:
    """Log supplement (checking MICRONUTRIENT_TUL), fasting mode, or neutral alcohol record."""
    require_health_consent(db, user.id)
    tz_name = _user_timezone(db, user.id)
    nutrients: dict[str, float] = {}
    tul_warning: str | None = None
    name = payload.name.strip()
    dose_val, dose_unit = payload.dose_value, payload.dose_unit

    if payload.entry_kind == "supplement":
        nutrients = _infer_supplement_nutrients(payload)
        tul_warning = _check_supplement_tul_warnings(
            db, user=user, tz_name=tz_name, entered=nutrients
        )
    elif payload.entry_kind == "fasting":
        if payload.fasting_mode and payload.fasting_mode != "custom":
            name = payload.fasting_mode
    elif payload.entry_kind == "alcohol":
        drinks, ethanol_g, ethanol_kcal = _compute_alcohol_metrics(payload)
        nutrients = {"standard_drinks": drinks, "ethanol_g": ethanol_g, "energy_kcal": ethanol_kcal}
        if dose_val is None:
            dose_val, dose_unit = drinks, "standard_drinks"

    row = SupplementAndFastingLog(
        user_id=user.id,
        entry_kind=payload.entry_kind,
        name=name,
        dose_value=dose_val,
        dose_unit=dose_unit,
        nutrients_json=nutrients,
        tul_warning=tul_warning,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_log(row)
