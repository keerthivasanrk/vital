# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From repo root:
#   uv run scripts/ci/check_contrast.py
# Or with system Python:
#   python scripts/ci/check_contrast.py
"""Verify WCAG 2.2 AA contrast ratios across mobile theme tokens, Switch tracks, and admin CSS."""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Final

NORMAL_TEXT_MIN: Final[float] = 4.5
UI_CONTRAST_MIN: Final[float] = 3.0
HEX_COLOR_RE: Final[re.Pattern[str]] = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")
TS_TOKEN_RE: Final[re.Pattern[str]] = re.compile(r'([A-Za-z0-9_]+)\s*:\s*"(#[0-9a-fA-F]{3,6})"')
CSS_VAR_RE: Final[re.Pattern[str]] = re.compile(r"(--[A-Za-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;")
SWITCH_PAIR_RE: Final[re.Pattern[str]] = re.compile(
    r'const\s+(offTrack|thumb)\s*=\s*isDark\s*\?\s*"(#[0-9a-fA-F]{3,6})"\s*:\s*"(#[0-9a-fA-F]{3,6})"'
)


class ContrastParseError(RuntimeError):
    """Raised when expected color tokens cannot be parsed from source files."""

    def __init__(self, file_path: Path, reason: str) -> None:
        """Initialize error with source path and parse failure reason."""
        super().__init__(f"{file_path}: {reason}")
        self.file_path = file_path
        self.reason = reason


@dataclass(frozen=True, slots=True)
class ColorCheck:
    """Single foreground/background contrast assertion."""

    surface: str
    pair_name: str
    fg_hex: str
    bg_hex: str
    min_ratio: float


def normalize_hex(raw: str) -> str:
    """Expand 3-digit hex codes to uppercase #RRGGBB."""
    value = raw.strip()
    if not HEX_COLOR_RE.match(value):
        raise ContrastParseError(Path("<hex>"), f"Invalid hex color literal: {raw!r}")
    digits = value[1:]
    if len(digits) == 3:
        digits = "".join(ch * 2 for ch in digits)
    return f"#{digits.upper()}"


def relative_luminance(hex_color: str) -> float:
    """Compute WCAG 2.2 relative luminance for a #RRGGBB sRGB color."""
    normalized = normalize_hex(hex_color)
    channels = (
        int(normalized[1:3], 16) / 255.0,
        int(normalized[3:5], 16) / 255.0,
        int(normalized[5:7], 16) / 255.0,
    )
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def contrast_ratio(fg_hex: str, bg_hex: str) -> float:
    """Return WCAG 2.2 contrast ratio >= 1.0 between two hex colors."""
    lum_fg = relative_luminance(fg_hex)
    lum_bg = relative_luminance(bg_hex)
    lighter = max(lum_fg, lum_bg)
    darker = min(lum_fg, lum_bg)
    return (lighter + 0.05) / (darker + 0.05)


def extract_ts_palette(file_path: Path, const_name: str) -> dict[str, str]:
    """Extract hex string properties from a TypeScript palette object literal."""
    text = file_path.read_text(encoding="utf-8")
    pattern = re.compile(
        rf"export\s+const\s+{re.escape(const_name)}\b[^=]*=\s*\{{(.*?)\}};",
        re.DOTALL,
    )
    match = pattern.search(text)
    if match is None:
        raise ContrastParseError(file_path, f"Missing palette block {const_name}")
    tokens = {k: normalize_hex(v) for k, v in TS_TOKEN_RE.findall(match.group(1))}
    if not tokens:
        raise ContrastParseError(file_path, f"No hex tokens found in {const_name}")
    return tokens


def extract_switch_colors(file_path: Path) -> dict[str, dict[str, str]]:
    """Extract dark/light Switch off-track and thumb hex colors from SettingsRow.tsx."""
    text = file_path.read_text(encoding="utf-8")
    result: dict[str, dict[str, str]] = {"dark": {}, "light": {}}
    for var_name, dark_hex, light_hex in SWITCH_PAIR_RE.findall(text):
        result["dark"][var_name] = normalize_hex(dark_hex)
        result["light"][var_name] = normalize_hex(light_hex)
    for mode in ("dark", "light"):
        if "offTrack" not in result[mode] or "thumb" not in result[mode]:
            raise ContrastParseError(file_path, f"Missing Switch offTrack/thumb colors for {mode}")
    return result


def extract_css_vars(file_path: Path) -> dict[str, str]:
    """Extract :root CSS custom properties and .btn-danger ink from globals.css."""
    text = file_path.read_text(encoding="utf-8")
    root_match = re.search(r":root\s*\{(.*?)\}", text, re.DOTALL)
    if root_match is None:
        raise ContrastParseError(file_path, "Missing :root CSS variable block")
    variables = {k: normalize_hex(v) for k, v in CSS_VAR_RE.findall(root_match.group(1))}
    danger_match = re.search(r"\.btn-danger\s*\{[^}]*color\s*:\s*(#[0-9a-fA-F]{3,6})\s*;", text)
    if danger_match is None:
        raise ContrastParseError(file_path, "Missing explicit .btn-danger text color")
    variables["btn-danger-fg"] = normalize_hex(danger_match.group(1))
    return variables


def build_palette_checks(
    surface: str,
    palette: dict[str, str],
    spec_rows: tuple[tuple[str, str, float], ...],
) -> list[ColorCheck]:
    """Resolve named palette token pairs into ColorCheck entries."""
    checks: list[ColorCheck] = []
    for fg_key, bg_key, min_ratio in spec_rows:
        checks.append(
            ColorCheck(
                surface=surface,
                pair_name=f"{fg_key} / {bg_key}",
                fg_hex=palette[fg_key],
                bg_hex=palette[bg_key],
                min_ratio=min_ratio,
            )
        )
    return checks


def collect_checks(repo_root: Path) -> list[ColorCheck]:
    """Parse all UI token sources and assemble WCAG 2.2 AA check matrix."""
    tokens_path = repo_root / "apps/mobile/src/theme/tokens.ts"
    switch_path = repo_root / "apps/mobile/src/components/ui/SettingsRow.tsx"
    admin_css_path = repo_root / "apps/admin/src/app/globals.css"

    dark = extract_ts_palette(tokens_path, "DARK_PALETTE")
    light = extract_ts_palette(tokens_path, "LIGHT_PALETTE")
    switch_colors = extract_switch_colors(switch_path)
    admin = extract_css_vars(admin_css_path)

    dark_specs: tuple[tuple[str, str, float], ...] = (
        ("textPrimary", "background", NORMAL_TEXT_MIN),
        ("textPrimary", "surface", NORMAL_TEXT_MIN),
        ("textPrimary", "surfaceElevated", NORMAL_TEXT_MIN),
        ("textSecondary", "background", NORMAL_TEXT_MIN),
        ("textSecondary", "surface", NORMAL_TEXT_MIN),
        ("textSecondary", "surfaceElevated", NORMAL_TEXT_MIN),
        ("textMuted", "background", NORMAL_TEXT_MIN),
        ("textMuted", "surface", NORMAL_TEXT_MIN),
        ("textMuted", "surfaceElevated", NORMAL_TEXT_MIN),
        ("accentLimeInk", "accentLime", NORMAL_TEXT_MIN),
        ("accentLimeText", "background", NORMAL_TEXT_MIN),
        ("accentLimeText", "surface", NORMAL_TEXT_MIN),
        ("accentCyan", "surface", NORMAL_TEXT_MIN),
        ("accentAI", "surface", NORMAL_TEXT_MIN),
        ("success", "surface", NORMAL_TEXT_MIN),
        ("warning", "surface", NORMAL_TEXT_MIN),
        ("error", "surface", NORMAL_TEXT_MIN),
    )
    light_specs: tuple[tuple[str, str, float], ...] = (
        ("textPrimary", "background", NORMAL_TEXT_MIN),
        ("textPrimary", "surface", NORMAL_TEXT_MIN),
        ("textPrimary", "surfaceElevated", NORMAL_TEXT_MIN),
        ("textSecondary", "background", NORMAL_TEXT_MIN),
        ("textSecondary", "surface", NORMAL_TEXT_MIN),
        ("textSecondary", "surfaceElevated", NORMAL_TEXT_MIN),
        ("textMuted", "background", NORMAL_TEXT_MIN),
        ("textMuted", "surface", NORMAL_TEXT_MIN),
        ("textMuted", "surfaceElevated", NORMAL_TEXT_MIN),
        ("accentLimeInk", "accentLime", NORMAL_TEXT_MIN),
        ("accentLimeText", "background", NORMAL_TEXT_MIN),
        ("accentLimeText", "surface", NORMAL_TEXT_MIN),
        ("accentLimeText", "surfaceElevated", NORMAL_TEXT_MIN),
        ("accentAI", "background", NORMAL_TEXT_MIN),
        ("accentAI", "surface", NORMAL_TEXT_MIN),
        ("error", "surface", NORMAL_TEXT_MIN),
        ("accentCyan", "surface", UI_CONTRAST_MIN),
        ("success", "surface", UI_CONTRAST_MIN),
        ("warning", "surface", UI_CONTRAST_MIN),
    )
    admin_specs: tuple[tuple[str, str, float], ...] = (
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

    return [
        *build_palette_checks("mobile-dark", dark, dark_specs),
        *build_palette_checks("mobile-light", light, light_specs),
        ColorCheck(
            surface="mobile-switch",
            pair_name="dark thumb / offTrack",
            fg_hex=switch_colors["dark"]["thumb"],
            bg_hex=switch_colors["dark"]["offTrack"],
            min_ratio=UI_CONTRAST_MIN,
        ),
        ColorCheck(
            surface="mobile-switch",
            pair_name="dark offTrack / surface",
            fg_hex=switch_colors["dark"]["offTrack"],
            bg_hex=dark["surface"],
            min_ratio=UI_CONTRAST_MIN,
        ),
        ColorCheck(
            surface="mobile-switch",
            pair_name="light thumb / offTrack",
            fg_hex=switch_colors["light"]["thumb"],
            bg_hex=switch_colors["light"]["offTrack"],
            min_ratio=UI_CONTRAST_MIN,
        ),
        ColorCheck(
            surface="mobile-switch",
            pair_name="light offTrack / surface",
            fg_hex=switch_colors["light"]["offTrack"],
            bg_hex=light["surface"],
            min_ratio=UI_CONTRAST_MIN,
        ),
        *build_palette_checks("admin-web", admin, admin_specs),
    ]


def main() -> int:
    """Compute contrast table and fail non-zero if any WCAG 2.2 check fails."""
    repo_root = Path(__file__).resolve().parents[2]
    checks = collect_checks(repo_root)
    failures = 0

    header = f"{'Surface':<14} {'Pair':<32} {'FG':<9} {'BG':<9} {'Ratio':>7} {'Min':>6} {'Status'}"
    print(header)
    print("-" * len(header))
    for item in checks:
        ratio = contrast_ratio(item.fg_hex, item.bg_hex)
        passed = ratio >= item.min_ratio
        if not passed:
            failures += 1
        status = "PASS" if passed else "FAIL"
        print(
            f"{item.surface:<14} {item.pair_name:<32} {item.fg_hex:<9} "
            f"{item.bg_hex:<9} {ratio:>6.2f}x {item.min_ratio:>5.1f}x {status}"
        )

    print(f"\nChecked {len(checks)} contrast pairs: {len(checks) - failures} passed, {failures} failed.")
    return 1 if failures > 0 else 0


if __name__ == "__main__":
    sys.exit(main())
