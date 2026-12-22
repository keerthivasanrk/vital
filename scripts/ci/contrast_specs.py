"""WCAG 2.2 AA contrast pair specifications for mobile palettes and admin CSS."""

from __future__ import annotations

from typing import Final

NORMAL_TEXT_MIN: Final[float] = 4.5
UI_CONTRAST_MIN: Final[float] = 3.0

SHARED_PHASE1_SPECS: Final[tuple[tuple[str, str, float], ...]] = (
    ("textPrimary", "background", NORMAL_TEXT_MIN),
    ("textPrimary", "surface", NORMAL_TEXT_MIN),
    ("textPrimary", "surfaceElevated", NORMAL_TEXT_MIN),
    ("textPrimary", "surfaceHighest", NORMAL_TEXT_MIN),
    ("textSecondary", "background", NORMAL_TEXT_MIN),
    ("textSecondary", "surface", NORMAL_TEXT_MIN),
    ("textSecondary", "surfaceElevated", NORMAL_TEXT_MIN),
    ("textSecondary", "surfaceHighest", NORMAL_TEXT_MIN),
    ("textMuted", "background", NORMAL_TEXT_MIN),
    ("textMuted", "surface", NORMAL_TEXT_MIN),
    ("textMuted", "surfaceElevated", NORMAL_TEXT_MIN),
    ("textMuted", "surfaceHighest", NORMAL_TEXT_MIN),
    ("accentLimeInk", "accentLime", NORMAL_TEXT_MIN),
    ("accentLimeText", "background", NORMAL_TEXT_MIN),
    ("accentLimeText", "surface", NORMAL_TEXT_MIN),
    ("accentLimeText", "surfaceElevated", NORMAL_TEXT_MIN),
    ("accentAIText", "background", NORMAL_TEXT_MIN),
    ("accentAIText", "surface", NORMAL_TEXT_MIN),
    ("accentAIText", "surfaceElevated", NORMAL_TEXT_MIN),
    ("successText", "background", NORMAL_TEXT_MIN),
    ("successText", "surface", NORMAL_TEXT_MIN),
    ("successText", "surfaceElevated", NORMAL_TEXT_MIN),
    ("warningText", "background", NORMAL_TEXT_MIN),
    ("warningText", "surface", NORMAL_TEXT_MIN),
    ("warningText", "surfaceElevated", NORMAL_TEXT_MIN),
    ("errorText", "background", NORMAL_TEXT_MIN),
    ("errorText", "surface", NORMAL_TEXT_MIN),
    ("errorText", "surfaceElevated", NORMAL_TEXT_MIN),
    ("info", "background", NORMAL_TEXT_MIN),
    ("info", "surface", NORMAL_TEXT_MIN),
    ("info", "surfaceElevated", NORMAL_TEXT_MIN),
)

DARK_SPECS: Final[tuple[tuple[str, str, float], ...]] = (
    *SHARED_PHASE1_SPECS,
    ("accentCyan", "surface", NORMAL_TEXT_MIN),
    ("accentAI", "surface", NORMAL_TEXT_MIN),
    ("success", "surface", NORMAL_TEXT_MIN),
    ("warning", "surface", NORMAL_TEXT_MIN),
    ("error", "surface", NORMAL_TEXT_MIN),
)

LIGHT_SPECS: Final[tuple[tuple[str, str, float], ...]] = (
    *SHARED_PHASE1_SPECS,
    ("accentAI", "background", NORMAL_TEXT_MIN),
    ("accentAI", "surface", NORMAL_TEXT_MIN),
    ("error", "surface", NORMAL_TEXT_MIN),
    ("accentCyan", "surface", UI_CONTRAST_MIN),
    ("success", "surface", UI_CONTRAST_MIN),
    ("warning", "surface", UI_CONTRAST_MIN),
)

SOFT_PILL_SPECS: Final[tuple[tuple[str, str, str, float], ...]] = (
    ("accentAIText", "accentAISoft", "background", NORMAL_TEXT_MIN),
    ("accentAIText", "accentAISoft", "surface", NORMAL_TEXT_MIN),
    ("accentAIText", "accentAISoft", "surfaceElevated", NORMAL_TEXT_MIN),
    ("accentLimeText", "accentLimeSoft", "background", NORMAL_TEXT_MIN),
    ("accentLimeText", "accentLimeSoft", "surface", NORMAL_TEXT_MIN),
    ("info", "infoSoft", "background", NORMAL_TEXT_MIN),
    ("info", "infoSoft", "surface", NORMAL_TEXT_MIN),
    ("successText", "successSoft", "background", NORMAL_TEXT_MIN),
    ("successText", "successSoft", "surface", NORMAL_TEXT_MIN),
    ("warningText", "warningSoft", "background", NORMAL_TEXT_MIN),
    ("warningText", "warningSoft", "surface", NORMAL_TEXT_MIN),
    ("errorText", "errorSoft", "background", NORMAL_TEXT_MIN),
    ("errorText", "errorSoft", "surface", NORMAL_TEXT_MIN),
)

ADMIN_SPECS: Final[tuple[tuple[str, str, float], ...]] = (
    ("--text", "--bg", NORMAL_TEXT_MIN),
    ("--text", "--surface", NORMAL_TEXT_MIN),
    ("--text", "--surface-elevated", NORMAL_TEXT_MIN),
    ("--text", "--btn-secondary-bg", NORMAL_TEXT_MIN),
    ("--muted", "--bg", NORMAL_TEXT_MIN),
    ("--muted", "--surface", NORMAL_TEXT_MIN),
    ("--muted", "--surface-elevated", NORMAL_TEXT_MIN),
    ("--accent-ink", "--accent", NORMAL_TEXT_MIN),
    ("--accent-text", "--surface", NORMAL_TEXT_MIN),
    ("--warning", "--surface", NORMAL_TEXT_MIN),
    ("btn-danger-fg", "--danger", NORMAL_TEXT_MIN),
    ("btn-danger-fg", "--danger-hover", NORMAL_TEXT_MIN),
    ("--danger-text", "--surface", NORMAL_TEXT_MIN),
    ("--focus-ring", "--bg", UI_CONTRAST_MIN),
    ("--focus-ring", "--surface", UI_CONTRAST_MIN),
)
