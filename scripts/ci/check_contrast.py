# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From repo root:
#   uv run scripts/ci/check_contrast.py
# Or with system Python:
#   python scripts/ci/check_contrast.py
"""Verify WCAG 2.2 AA contrast ratios across mobile theme tokens, buttons, Switch, and admin CSS."""

from __future__ import annotations

import sys
from dataclasses import dataclass
from pathlib import Path

from contrast_extractors import (
    AURA_DOMAIN_KEYS,
    alpha_composite,
    extract_aura_domains,
    extract_button_inks,
    extract_css_vars,
    extract_switch_colors,
    extract_ts_palette,
    extract_ts_rgba_tokens,
    normalize_hex,
)
from contrast_specs import (
    ADMIN_SPECS,
    DARK_SPECS,
    LIGHT_SPECS,
    NORMAL_TEXT_MIN,
    SOFT_PILL_SPECS,
    UI_CONTRAST_MIN,
)


@dataclass(frozen=True, slots=True)
class ColorCheck:
    """Single foreground/background contrast assertion."""

    surface: str
    pair_name: str
    fg_hex: str
    bg_hex: str
    min_ratio: float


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


def build_palette_checks(
    surface: str,
    palette: dict[str, str],
    spec_rows: tuple[tuple[str, str, float], ...],
) -> list[ColorCheck]:
    """Resolve named palette token pairs into ColorCheck entries."""
    return [
        ColorCheck(
            surface=surface,
            pair_name=f"{fg_key} / {bg_key}",
            fg_hex=palette[fg_key],
            bg_hex=palette[bg_key],
            min_ratio=min_ratio,
        )
        for fg_key, bg_key, min_ratio in spec_rows
    ]


def build_soft_pill_checks(
    surface: str,
    palette: dict[str, str],
    rgba_tokens: dict[str, str],
    pill_specs: tuple[tuple[str, str, str, float], ...],
) -> list[ColorCheck]:
    """Alpha-composite soft rgba pill fills over base surfaces and assert text contrast."""
    return [
        ColorCheck(
            surface=surface,
            pair_name=f"{fg_key} / {soft_key}@{base_key}",
            fg_hex=palette[fg_key],
            bg_hex=alpha_composite(rgba_tokens[soft_key], palette[base_key]),
            min_ratio=min_ratio,
        )
        for fg_key, soft_key, base_key, min_ratio in pill_specs
    ]


def build_aura_domain_checks(
    surface: str,
    domain_accents: dict[str, str],
    palette: dict[str, str],
) -> list[ColorCheck]:
    """Assert Aura domain accents satisfy UI component contrast over card surfaces."""
    return [
        ColorCheck(
            surface=surface,
            pair_name=f"{domain}.accent / {bg_key}",
            fg_hex=domain_accents[domain],
            bg_hex=palette[bg_key],
            min_ratio=UI_CONTRAST_MIN,
        )
        for domain in AURA_DOMAIN_KEYS
        for bg_key in ("surface", "surfaceElevated")
    ]


def build_button_checks(
    surface: str,
    component_name: str,
    inks: dict[str, str],
    palette: dict[str, str],
) -> list[ColorCheck]:
    """Assert ai and danger button ink contrast over accentAI and error backgrounds."""
    return [
        ColorCheck(
            surface=surface,
            pair_name=f"{component_name}.ai {inks['ai']} / accentAI",
            fg_hex=inks["ai"],
            bg_hex=palette["accentAI"],
            min_ratio=NORMAL_TEXT_MIN,
        ),
        ColorCheck(
            surface=surface,
            pair_name=f"{component_name}.danger {inks['danger']} / error",
            fg_hex=inks["danger"],
            bg_hex=palette["error"],
            min_ratio=NORMAL_TEXT_MIN,
        ),
    ]


def collect_checks(repo_root: Path) -> list[ColorCheck]:
    """Parse all UI token sources and assemble WCAG 2.2 AA check matrix."""
    tokens_path = repo_root / "apps/mobile/src/theme/tokens.ts"
    aura_path = repo_root / "apps/mobile/src/theme/aura.ts"
    button_path = repo_root / "apps/mobile/src/components/ui/Button.tsx"
    vital_button_path = repo_root / "apps/mobile/src/components/ui/VitalButton.tsx"
    switch_path = repo_root / "apps/mobile/src/components/ui/SettingsRow.tsx"
    admin_css_path = repo_root / "apps/admin/src/app/globals.css"

    dark = extract_ts_palette(tokens_path, "DARK_PALETTE")
    dark_rgba = extract_ts_rgba_tokens(tokens_path, "DARK_PALETTE")
    light = extract_ts_palette(tokens_path, "LIGHT_PALETTE")
    light_rgba = extract_ts_rgba_tokens(tokens_path, "LIGHT_PALETTE")
    aura_domains = extract_aura_domains(aura_path)
    button_inks = extract_button_inks(button_path, table_name="table", nested_ink_key=True)
    vital_button_inks = extract_button_inks(vital_button_path, table_name="inkMap", nested_ink_key=False)
    switch_colors = extract_switch_colors(switch_path)
    admin = extract_css_vars(admin_css_path)

    return [
        *build_palette_checks("mobile-dark", dark, DARK_SPECS),
        *build_button_checks("mobile-dark", "Button", button_inks["dark"], dark),
        *build_button_checks("mobile-dark", "VitalButton", vital_button_inks["dark"], dark),
        *build_soft_pill_checks("mobile-dark-pill", dark, dark_rgba, SOFT_PILL_SPECS),
        *build_palette_checks("mobile-light", light, LIGHT_SPECS),
        *build_button_checks("mobile-light", "Button", button_inks["light"], light),
        *build_button_checks("mobile-light", "VitalButton", vital_button_inks["light"], light),
        *build_soft_pill_checks("mobile-light-pill", light, light_rgba, SOFT_PILL_SPECS),
        *build_aura_domain_checks("aura-domain-dark", aura_domains["dark"], dark),
        *build_aura_domain_checks("aura-domain-light", aura_domains["light"], light),
        *[
            ColorCheck(
                surface="mobile-switch",
                pair_name=f"{mode} thumb / offTrack",
                fg_hex=switch_colors[mode]["thumb"],
                bg_hex=switch_colors[mode]["offTrack"],
                min_ratio=UI_CONTRAST_MIN,
            )
            for mode in ("dark", "light")
        ],
        ColorCheck(
            surface="mobile-switch",
            pair_name="dark offTrack / surface",
            fg_hex=switch_colors["dark"]["offTrack"],
            bg_hex=dark["surface"],
            min_ratio=UI_CONTRAST_MIN,
        ),
        ColorCheck(
            surface="mobile-switch",
            pair_name="light offTrack / surface",
            fg_hex=switch_colors["light"]["offTrack"],
            bg_hex=light["surface"],
            min_ratio=UI_CONTRAST_MIN,
        ),
        *build_palette_checks("admin-web", admin, ADMIN_SPECS),
    ]


def main() -> int:
    """Compute contrast table and fail non-zero if any WCAG 2.2 check fails."""
    repo_root = Path(__file__).resolve().parents[2]
    checks = collect_checks(repo_root)
    failures = 0

    header = f"{'Surface':<18} {'Pair':<42} {'FG':<9} {'BG':<9} {'Ratio':>7} {'Min':>6} {'Status'}"
    print(header)
    print("-" * len(header))
    for item in checks:
        ratio = contrast_ratio(item.fg_hex, item.bg_hex)
        passed = ratio >= item.min_ratio
        if not passed:
            failures += 1
        status = "PASS" if passed else "FAIL"
        print(
            f"{item.surface:<18} {item.pair_name:<42} {item.fg_hex:<9} "
            f"{item.bg_hex:<9} {ratio:>6.2f}x {item.min_ratio:>5.1f}x {status}"
        )

    print(f"\nChecked {len(checks)} contrast pairs: {len(checks) - failures} passed, {failures} failed.")
    return 1 if failures > 0 else 0


if __name__ == "__main__":
    sys.exit(main())
