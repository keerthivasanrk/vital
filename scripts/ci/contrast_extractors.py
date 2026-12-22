"""Source token and component color extractors for WCAG 2.2 AA contrast verification."""

from __future__ import annotations

import re
from collections.abc import Mapping
from pathlib import Path
from typing import Final

HEX_COLOR_RE: Final[re.Pattern[str]] = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")
RGBA_COLOR_RE: Final[re.Pattern[str]] = re.compile(
    r"^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|1|0?\.\d+)\s*\)$"
)
TS_TOKEN_RE: Final[re.Pattern[str]] = re.compile(r'([A-Za-z0-9_]+)\s*:\s*"(#[0-9a-fA-F]{3,6})"')
TS_RGBA_RE: Final[re.Pattern[str]] = re.compile(
    r'([A-Za-z0-9_]+)\s*:\s*"(rgba\([^"]+\))"'
)
CSS_VAR_RE: Final[re.Pattern[str]] = re.compile(
    r"(--[A-Za-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;"
)
SWITCH_PAIR_RE: Final[re.Pattern[str]] = re.compile(
    r'const\s+(offTrack|thumb)\s*=\s*isDark\s*\?\s*"(#[0-9a-fA-F]{3,6})"\s*:\s*"(#[0-9a-fA-F]{3,6})"'
)
MODE_TERNARY_RE: Final[re.Pattern[str]] = re.compile(
    r'^palette\.mode\s*===\s*"(dark|light)"\s*\?\s*"(#[0-9a-fA-F]{3,6})"\s*:\s*"(#[0-9a-fA-F]{3,6})"$'
)
LOCAL_CONST_RE: Final[re.Pattern[str]] = re.compile(
    r"const\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([^;\n]+);"
)
AURA_DOMAIN_KEYS: Final[tuple[str, ...]] = ("fuel", "flow", "train", "rest", "vita")
BUTTON_INK_VARIANTS: Final[tuple[str, ...]] = ("ai", "danger")


class ContrastParseError(RuntimeError):
    """Raised when expected color tokens cannot be parsed from source files."""

    def __init__(self, file_path: Path, reason: str) -> None:
        """Initialize error with source path and parse failure reason."""
        super().__init__(f"{file_path}: {reason}")
        self.file_path = file_path
        self.reason = reason


def normalize_hex(raw: str) -> str:
    """Expand 3-digit hex codes to uppercase #RRGGBB."""
    value = raw.strip()
    if not HEX_COLOR_RE.match(value):
        raise ContrastParseError(Path("<hex>"), f"Invalid hex color literal: {raw!r}")
    digits = value[1:]
    if len(digits) == 3:
        digits = "".join(ch * 2 for ch in digits)
    return f"#{digits.upper()}"


def alpha_composite(rgba_color: str, bg_hex: str) -> str:
    """Alpha-composite an rgba(r, g, b, a) color over an opaque #RRGGBB background."""
    match = RGBA_COLOR_RE.match(rgba_color.strip())
    if match is None:
        raise ContrastParseError(Path("<rgba>"), f"Invalid rgba color literal: {rgba_color!r}")
    r_fg, g_fg, b_fg = int(match.group(1)), int(match.group(2)), int(match.group(3))
    alpha = float(match.group(4))
    if any(channel > 255 for channel in (r_fg, g_fg, b_fg)) or not (0.0 <= alpha <= 1.0):
        raise ContrastParseError(Path("<rgba>"), f"Out-of-range rgba color literal: {rgba_color!r}")
    bg_norm = normalize_hex(bg_hex)
    r_bg = int(bg_norm[1:3], 16)
    g_bg = int(bg_norm[3:5], 16)
    b_bg = int(bg_norm[5:7], 16)
    r_out = round(r_fg * alpha + r_bg * (1.0 - alpha))
    g_out = round(g_fg * alpha + g_bg * (1.0 - alpha))
    b_out = round(b_fg * alpha + b_bg * (1.0 - alpha))
    return f"#{r_out:02X}{g_out:02X}{b_out:02X}"


def extract_ts_object_body(
    text: str,
    const_name: str,
    file_path: Path,
    *,
    exported_only: bool = True,
) -> str:
    """Extract the balanced outer {...} body of a TypeScript const object literal."""
    prefix = r"export\s+" if exported_only else r"(?:export\s+)?"
    decl = re.search(rf"{prefix}const\s+{re.escape(const_name)}\b[^=]*=\s*\{{", text, re.DOTALL)
    if decl is None:
        raise ContrastParseError(file_path, f"Missing object block {const_name}")
    start_idx = decl.end() - 1
    depth = 0
    in_quote: str | None = None
    escaped = False
    for idx in range(start_idx, len(text)):
        ch = text[idx]
        if in_quote is not None:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == in_quote:
                in_quote = None
            continue
        if ch in ('"', "'", "`"):
            in_quote = ch
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return text[start_idx + 1 : idx]
    raise ContrastParseError(file_path, f"Unclosed object block {const_name}")


def extract_ts_palette(file_path: Path, const_name: str) -> dict[str, str]:
    """Extract hex string properties from a TypeScript palette object literal."""
    text = file_path.read_text(encoding="utf-8")
    body = extract_ts_object_body(text, const_name, file_path)
    tokens = {k: normalize_hex(v) for k, v in TS_TOKEN_RE.findall(body)}
    if not tokens:
        raise ContrastParseError(file_path, f"No hex tokens found in {const_name}")
    return tokens


def extract_ts_rgba_tokens(file_path: Path, const_name: str) -> dict[str, str]:
    """Extract rgba(...) string properties from a TypeScript palette object literal."""
    text = file_path.read_text(encoding="utf-8")
    body = extract_ts_object_body(text, const_name, file_path)
    return {k: v.strip() for k, v in TS_RGBA_RE.findall(body)}


def extract_aura_domains(file_path: Path) -> dict[str, dict[str, str]]:
    """Extract dark/light AURA_DOMAINS accent hex colors from aura.ts."""
    text = file_path.read_text(encoding="utf-8")
    outer_body = extract_ts_object_body(text, "AURA_DOMAINS", file_path)
    result: dict[str, dict[str, str]] = {}
    for mode in ("dark", "light"):
        mode_match = re.search(rf"\b{mode}\s*:\s*\{{", outer_body)
        if mode_match is None:
            raise ContrastParseError(file_path, f"Missing {mode} block in AURA_DOMAINS")
        depth = 0
        start = mode_match.end() - 1
        end = -1
        for idx in range(start, len(outer_body)):
            if outer_body[idx] == "{":
                depth += 1
            elif outer_body[idx] == "}":
                depth -= 1
                if depth == 0:
                    end = idx
                    break
        if end < 0:
            raise ContrastParseError(file_path, f"Unclosed {mode} block in AURA_DOMAINS")
        mode_body = outer_body[start + 1 : end]
        domain_accents: dict[str, str] = {}
        for domain in AURA_DOMAIN_KEYS:
            dom_match = re.search(
                rf'\b{re.escape(domain)}\s*:\s*\{{[^}}]*\baccent\s*:\s*"(#[0-9a-fA-F]{{3,6}})"',
                mode_body,
                re.DOTALL,
            )
            if dom_match is None:
                raise ContrastParseError(file_path, f"Missing {mode}.{domain}.accent in AURA_DOMAINS")
            domain_accents[domain] = normalize_hex(dom_match.group(1))
        result[mode] = domain_accents
    return result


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


def _resolve_mode_hex(
    expr: str,
    local_bindings: Mapping[str, str],
    file_path: Path,
    label: str,
) -> dict[str, str]:
    """Resolve a static hex literal or palette.mode ternary into dark/light hex colors."""
    candidate = expr.strip()
    if candidate in local_bindings:
        candidate = local_bindings[candidate].strip()
    if candidate.startswith('"') and candidate.endswith('"'):
        hex_val = normalize_hex(candidate[1:-1])
        return {"dark": hex_val, "light": hex_val}
    ternary = MODE_TERNARY_RE.match(candidate)
    if ternary is not None:
        branch_mode, first_hex, second_hex = ternary.groups()
        first_norm = normalize_hex(first_hex)
        second_norm = normalize_hex(second_hex)
        if branch_mode == "dark":
            return {"dark": first_norm, "light": second_norm}
        return {"dark": second_norm, "light": first_norm}
    raise ContrastParseError(file_path, f"Unsupported ink expression for {label}: {expr!r}")


def extract_button_inks(
    file_path: Path,
    *,
    table_name: str,
    nested_ink_key: bool,
) -> dict[str, dict[str, str]]:
    """Extract dark/light ai and danger button ink colors from a TS button component."""
    text = file_path.read_text(encoding="utf-8")
    local_bindings = {name: val.strip() for name, val in LOCAL_CONST_RE.findall(text)}
    body = extract_ts_object_body(text, table_name, file_path, exported_only=False)
    result: dict[str, dict[str, str]] = {"dark": {}, "light": {}}
    for variant in BUTTON_INK_VARIANTS:
        pattern = (
            rf"\b{variant}\s*:\s*\{{[^}}]*?\bink\s*:\s*([^,\}}]+)"
            if nested_ink_key
            else rf"\b{variant}\s*:\s*([^,\}}]+)"
        )
        match = re.search(pattern, body, re.DOTALL)
        if match is None:
            raise ContrastParseError(file_path, f"Missing {variant} ink in {table_name}")
        resolved = _resolve_mode_hex(match.group(1), local_bindings, file_path, f"{table_name}.{variant}")
        result["dark"][variant] = resolved["dark"]
        result["light"][variant] = resolved["light"]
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
