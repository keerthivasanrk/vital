"""Adaptive notification template registry, deep links, and actionable buttons."""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Final

from app.modules.platform.notification_template_copy import NOTIFICATION_COPY

SUPPORTED_LANGUAGES: Final[tuple[str, ...]] = ("en", "hi", "ta")
SUPPORTED_TONES: Final[tuple[str, ...]] = ("gentle", "direct", "quiet")


class NotificationCategory(StrEnum):
    """Canonical adaptive notification categories."""

    HYDRATION = "hydration"
    MEALS = "meals"
    WORKOUTS = "workouts"
    RECOVERY = "recovery"
    WEIGH_IN = "weigh_in"
    CHECK_INS = "check_ins"
    BATTLES = "battles"
    SOCIAL = "social"
    COACH_MESSAGES = "coach_messages"
    SYSTEM = "system"
    DAILY_DROP = "daily_drop"


_CATEGORY_ALIASES: Final[dict[str, str]] = {
    "meal": "meals",
    "nutrition": "meals",
    "workout": "workouts",
    "fitness": "workouts",
    "checkin": "check_ins",
    "check_in": "check_ins",
    "battle": "battles",
    "coach": "coach_messages",
    "gamification": "system",
    "moderation": "system",
    "weighin": "weigh_in",
}

CATEGORY_DEEP_LINKS: Final[dict[str, str]] = {
    "hydration": "/(tabs)/today?focus=hydration",
    "meals": "/(tabs)/today?focus=meals",
    "workouts": "/(tabs)/today?focus=workouts",
    "recovery": "/(tabs)/today?focus=recovery",
    "weigh_in": "/(tabs)/you?focus=measurements",
    "check_ins": "/(tabs)/vita?focus=checkin",
    "battles": "/(tabs)/pulse?tab=battles",
    "social": "/(tabs)/pulse",
    "coach_messages": "/(tabs)/vita",
    "system": "/(tabs)/today",
    "daily_drop": "/(tabs)/today?focus=daily-drop",
}


@dataclass(frozen=True, slots=True)
class RenderedNotification:
    """Localized, tone-adapted notification payload ready for dispatch."""

    category: str
    language: str
    tone: str
    title: str
    body: str
    deep_link: str
    action_buttons: list[dict[str, str]]


def normalize_category(category: str) -> str:
    """Normalize category aliases onto the 11 canonical notification categories."""
    cleaned = category.strip().lower()
    mapped = _CATEGORY_ALIASES.get(cleaned, cleaned)
    if mapped in NOTIFICATION_COPY:
        return mapped
    return NotificationCategory.SYSTEM.value


def normalize_language(language: str | None) -> str:
    """Normalize preferred language onto supported locales (en, hi, ta)."""
    cleaned = (language or "en").strip().lower()[:2]
    return cleaned if cleaned in SUPPORTED_LANGUAGES else "en"


def normalize_tone(tone: str | None) -> str:
    """Normalize notification tone onto gentle, direct, or quiet."""
    cleaned = (tone or "gentle").strip().lower()
    return cleaned if cleaned in SUPPORTED_TONES else "gentle"


def default_action_buttons(category: str) -> list[dict[str, str]]:
    """Build actionable quick-reply buttons for a normalized notification category."""
    norm = normalize_category(category)
    buttons: list[dict[str, str]] = []
    if norm == NotificationCategory.HYDRATION.value:
        buttons.append({"id": "add_water_250ml", "label": "+250 ml", "action": "add_water_250ml"})
    buttons.append({"id": "mark_done", "label": "Mark done", "action": "mark_done"})
    if norm in {
        NotificationCategory.HYDRATION.value,
        NotificationCategory.MEALS.value,
        NotificationCategory.WORKOUTS.value,
        NotificationCategory.RECOVERY.value,
        NotificationCategory.WEIGH_IN.value,
        NotificationCategory.CHECK_INS.value,
        NotificationCategory.DAILY_DROP.value,
    }:
        buttons.append({"id": "snooze_30m", "label": "Snooze 30m", "action": "snooze_30m"})
    return buttons


def resolve_notification_template(
    category: str,
    *,
    language: str | None = "en",
    tone: str | None = "gentle",
    title_override: str | None = None,
    body_override: str | None = None,
    deep_link_override: str | None = None,
) -> RenderedNotification:
    """Resolve localized title, body, deep link, and action buttons with safe fallbacks."""
    norm_cat = normalize_category(category)
    norm_lang = normalize_language(language)
    norm_tone = normalize_tone(tone)
    lang_map = NOTIFICATION_COPY[norm_cat].get(norm_lang, NOTIFICATION_COPY[norm_cat]["en"])
    base_title, base_body = lang_map.get(norm_tone, lang_map["gentle"])

    return RenderedNotification(
        category=norm_cat,
        language=norm_lang,
        tone=norm_tone,
        title=(title_override.strip() if title_override and title_override.strip() else base_title)[:160],
        body=body_override.strip() if body_override and body_override.strip() else base_body,
        deep_link=deep_link_override or CATEGORY_DEEP_LINKS.get(norm_cat, "/(tabs)/today"),
        action_buttons=default_action_buttons(norm_cat),
    )
