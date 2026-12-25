"""Shared preference loading, allergen/IFCT filtering, and slot/shopping helpers."""

from dataclasses import dataclass
from datetime import datetime
from typing import Final
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.health.models import UserHealthScreening
from app.modules.identity.models import User, UserPreference, UserProfile, UserSettings
from app.modules.nutrition.models import SupplementAndFastingLog

_RESTRICTION_TO_ALLERGENS: Final[dict[str, tuple[str, ...]]] = {
    "dairy": ("dairy",), "milk": ("dairy",), "lactose": ("dairy",),
    "lactose_free": ("dairy",), "dairy_free": ("dairy",),
    "gluten": ("gluten",), "wheat": ("gluten",), "gluten_free": ("gluten",),
    "peanut": ("peanuts",), "peanuts": ("peanuts",), "groundnut": ("peanuts",),
    "peanut_allergy": ("peanuts",),
    "tree_nut": ("tree_nuts",), "tree_nuts": ("tree_nuts",),
    "nut_allergy": ("peanuts", "tree_nuts"), "no_nuts": ("peanuts", "tree_nuts"),
    "nuts": ("peanuts", "tree_nuts"),
    "soy": ("soy",), "soya": ("soy",), "soy_free": ("soy",),
    "egg": ("eggs",), "eggs": ("eggs",), "egg_free": ("eggs",), "no_eggs": ("eggs",),
    "seafood": ("seafood",), "fish": ("seafood",), "shellfish": ("seafood",),
}
_VRAT_FASTING_KEYWORDS: Final[tuple[str, ...]] = ("navratri", "ekadashi", "vrat", "upvas")
_SHOPPING_CATEGORY_MAP: Final[dict[str, str]] = {
    "grains": "Grains & Dals",
    "legumes": "Grains & Dals",
    "fasting": "Grains & Dals",
    "dairy": "Dairy & Protein",
    "eggs": "Dairy & Protein",
    "poultry": "Dairy & Protein",
    "meat": "Dairy & Protein",
    "seafood": "Dairy & Protein",
    "supplements": "Dairy & Protein",
    "vegetables": "Produce",
    "fruits": "Produce",
}


@dataclass(frozen=True, slots=True)
class UserNutritionContext:
    """Resolved dietary, allergen, fasting, and privacy flags for planning."""

    dietary_pattern: str
    excluded_allergens: frozenset[str]
    require_allium_free: bool
    fasting_active: bool
    fasting_vrat_strict: bool
    no_numbers_mode: bool
    conservative_mode: bool
    kidney_care: bool
    budget_inr_per_day: int | None
    timezone: str
    typical_meal_times: dict[str, str]


@dataclass(frozen=True, slots=True)
class PlannerCandidate:
    """Normalized commercially licensed food or curated recipe option."""

    option_id: str
    kind: str
    food_id: str | None
    recipe_id: str | None
    title: str
    category: str
    meal_slots: tuple[str, ...]
    serving_label: str
    calories: float
    protein_g: float
    carbs_g: float
    fat_g: float
    fibre_g: float
    prep_minutes: int
    estimated_cost_inr: int
    dietary_tags: tuple[str, ...]
    allergens: tuple[str, ...]


def shopping_category_for_food_category(category: str) -> str:
    """Map food catalog category to one of the 4 categorized shopping list sections."""
    return _SHOPPING_CATEGORY_MAP.get(category.strip().lower(), "Pantry & Fats")


def infer_meal_slot(timezone_name: str, typical_meal_times: dict[str, str] | None = None) -> str:
    """Determine current local meal slot from user's IANA timezone."""
    _ = typical_meal_times
    try:
        tz = ZoneInfo(timezone_name or "Asia/Kolkata")
    except ZoneInfoNotFoundError:
        tz = ZoneInfo("UTC")
    hour = datetime.now(tz).hour
    if hour < 11:
        return "breakfast"
    if hour < 15:
        return "lunch"
    if hour < 18:
        return "snack"
    return "dinner"


def _normalize_pattern(raw_pattern: str | None, restrictions: set[str]) -> str:
    pat = (raw_pattern or "").strip().lower()
    if pat in {"jain", "jain_safe"} or "jain" in restrictions or "jain_safe" in restrictions:
        return "jain"
    if pat == "vegan" or "vegan" in restrictions:
        return "vegan"
    if pat == "vegetarian" or "vegetarian" in restrictions:
        return "vegetarian"
    if pat == "eggitarian" or "eggitarian" in restrictions:
        return "eggitarian"
    if pat in {"fasting", "fasting_navratri"}:
        return "vegetarian"
    return pat


def load_user_nutrition_context(
    db: Session,
    user: User,
    *,
    fasting_today: bool = False,
    dietary_pattern_override: str | None = None,
    budget_override: int | None = None,
) -> UserNutritionContext:
    """Load UserPreference, UserProfile, UserSettings, Screening, and active fasting context."""
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    settings = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    screening = db.scalar(select(UserHealthScreening).where(UserHealthScreening.user_id == user.id))

    raw_restrictions: list[str] = []
    if prefs:
        raw_restrictions.extend(prefs.dietary_restrictions or ())
        extra_allergies = getattr(prefs, "allergies", None)
        if isinstance(extra_allergies, (list, tuple, set)):
            raw_restrictions.extend(str(a) for a in extra_allergies)
        tp_allergies = (prefs.training_preferences or {}).get("allergies")
        if isinstance(tp_allergies, (list, tuple, set)):
            raw_restrictions.extend(str(a) for a in tp_allergies)

    norm_restr = {r.strip().lower().replace("-", "_").replace(" ", "_") for r in raw_restrictions if r}
    excluded_allergens: set[str] = set()
    for token in norm_restr:
        if token in _RESTRICTION_TO_ALLERGENS:
            excluded_allergens.update(_RESTRICTION_TO_ALLERGENS[token])
        else:
            cleaned = token.removeprefix("no_").removesuffix("_free").removesuffix("_allergy")
            if cleaned in {"dairy", "gluten", "peanuts", "soy", "tree_nuts", "eggs", "seafood"}:
                excluded_allergens.add(cleaned)

    pattern = _normalize_pattern(
        dietary_pattern_override if dietary_pattern_override is not None else (prefs.dietary_pattern if prefs else None),
        norm_restr,
    )
    fasting_logs = db.scalars(
        select(SupplementAndFastingLog)
        .where(SupplementAndFastingLog.user_id == user.id, SupplementAndFastingLog.entry_kind == "fasting")
        .order_by(SupplementAndFastingLog.logged_at.desc())
        .limit(5)
    ).all()
    has_vrat_pref = bool({"fasting", "fasting_navratri"} & norm_restr) or (
        (dietary_pattern_override or (prefs.dietary_pattern if prefs else "") or "").lower()
        in {"fasting", "fasting_navratri"}
    )
    vrat_log = any(any(kw in log.name.lower() for kw in _VRAT_FASTING_KEYWORDS) for log in fasting_logs)
    conds = {c.lower() for c in (screening.conditions or ())} if screening else set()

    return UserNutritionContext(
        dietary_pattern=pattern,
        excluded_allergens=frozenset(excluded_allergens),
        require_allium_free=("no_onion_garlic" in norm_restr or "allium_free" in norm_restr or pattern == "jain"),
        fasting_active=bool(fasting_today or has_vrat_pref),
        fasting_vrat_strict=bool(has_vrat_pref or (fasting_today and vrat_log)),
        no_numbers_mode=bool(settings and settings.no_numbers_mode),
        conservative_mode=bool(screening and screening.conservative_mode),
        kidney_care=("kidney_disease" in conds),
        budget_inr_per_day=budget_override if budget_override is not None else (prefs.approximate_food_budget_inr if prefs else None),
        timezone=profile.timezone if profile else "Asia/Kolkata",
        typical_meal_times=dict(prefs.typical_meal_times or {}) if prefs else {},
    )


def item_matches_context(
    tags: set[str],
    allergens: set[str],
    category: str,
    ctx: UserNutritionContext,
    *,
    strict_fasting: bool = True,
) -> bool:
    """Return True if food/recipe satisfies allergens, dietary pattern, and optional fasting gate."""
    if {"alcohol", "supplement"} & tags or category in {"fats", "condiments", "supplements"}:
        return False
    if ctx.excluded_allergens & allergens:
        return False
    if ctx.require_allium_free and not ({"jain_safe", "jain", "allium_free"} & tags):
        return False

    if ctx.dietary_pattern == "jain" and not ({"jain_safe", "jain"} & tags):
        return False
    if ctx.dietary_pattern == "vegan" and ("vegan" not in tags or bool({"dairy", "eggs", "seafood"} & allergens)):
        return False
    if ctx.dietary_pattern == "vegetarian":
        if "vegetarian" not in tags or ({"non_veg", "non_vegetarian", "eggitarian", "vegetarian_eggitarian"} & tags):
            return False
        if {"eggs", "seafood"} & allergens:
            return False
    if ctx.dietary_pattern == "eggitarian":
        if not ({"vegetarian", "vegan", "eggitarian", "vegetarian_eggitarian"} & tags):
            return False
        if {"non_veg", "non_vegetarian"} & tags or ("seafood" in allergens):
            return False

    if not (strict_fasting and ctx.fasting_vrat_strict):
        return True
    return bool({"fasting_navratri", "fasting"} & tags or category == "fasting")
