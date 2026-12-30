# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From repo root:
#   python scripts/ci/check_i18n_parity.py
# Or from backend/:
#   python ../scripts/ci/check_i18n_parity.py
"""Blocking Phase 10 CI gate validating en/hi/ta i18n parity, placeholders, and scripts."""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Final

LOCALES: Final[tuple[str, ...]] = ("en", "hi", "ta")
ALLOWED_NON_NATIVE_KEYS: Final[frozenset[str]] = frozenset(
    {"welcome.brandTag", "welcome.slideCounter", "pulse.title"}
)
PLACEHOLDER_RE: Final[re.Pattern[str]] = re.compile(r"\{\{\s*([a-zA-Z0-9_]+)\s*\}\}")
UNCLOSED_BRACE_RE: Final[re.Pattern[str]] = re.compile(r"\{\{[^}]*$|^[^{]*\}\}")
ENGLISH_SENTENCE_LEAK_RE: Final[re.Pattern[str]] = re.compile(
    r"\b[A-Za-z]{2,}(?:\s+[A-Za-z]{2,}){3,}\b"
)
SCRIPT_RANGES: Final[dict[str, tuple[str, str]]] = {
    "hi": ("\u0900", "\u097f"),
    "ta": ("\u0b80", "\u0bff"),
}


class DuplicateLocaleKeyError(ValueError):
    """Raised when a locale JSON file contains duplicate object keys."""

    def __init__(self, locale: str, key: str) -> None:
        super().__init__(f"{locale}.json contains duplicate key '{key}'")


@dataclass(frozen=True, slots=True)
class I18nViolation:
    """Single i18n parity, placeholder, or translation leak violation."""

    locale: str
    key_path: str
    rule: str
    detail: str


def _strict_pairs_hook(locale: str) -> Any:
    def _hook(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
        obj: dict[str, Any] = {}
        for key, val in pairs:
            if key in obj:
                raise DuplicateLocaleKeyError(locale, key)
            obj[key] = val
        return obj

    return _hook


def _flatten_leaves(
    node: Any, prefix: str, locale: str, violations: list[I18nViolation]
) -> dict[str, str]:
    if isinstance(node, str):
        return {prefix: node}
    if isinstance(node, dict):
        out: dict[str, str] = {}
        for key, val in node.items():
            path = f"{prefix}.{key}" if prefix else str(key)
            out.update(_flatten_leaves(val, path, locale, violations))
        return out
    violations.append(
        I18nViolation(locale, prefix or "<root>", "non-string-leaf", f"Expected string, got {type(node).__name__}")
    )
    return {}


def load_locale_leaves(
    locales_dir: Path,
) -> tuple[dict[str, dict[str, str]], list[I18nViolation]]:
    """Parse {en,hi,ta}.json with duplicate-key rejection and flatten leaf strings."""
    parsed: dict[str, dict[str, str]] = {}
    violations: list[I18nViolation] = []
    for loc in LOCALES:
        fp = locales_dir / f"{loc}.json"
        if not fp.is_file():
            violations.append(I18nViolation(loc, "<file>", "missing-locale-file", f"Missing {fp}"))
            continue
        try:
            raw_obj = json.loads(
                fp.read_text(encoding="utf-8"),
                object_pairs_hook=_strict_pairs_hook(loc),
            )
        except (DuplicateLocaleKeyError, json.JSONDecodeError) as exc:
            violations.append(I18nViolation(loc, "<file>", "invalid-json", str(exc)))
            continue
        if not isinstance(raw_obj, dict):
            violations.append(I18nViolation(loc, "<root>", "invalid-root", "Locale root must be a JSON object"))
            continue
        parsed[loc] = _flatten_leaves(raw_obj, "", loc, violations)
    return parsed, violations


def _has_native_script(text: str, lang: str) -> bool:
    lo, hi = SCRIPT_RANGES[lang]
    return any(lo <= ch <= hi for ch in text)


def validate_i18n_parity(locales_dir: Path) -> tuple[list[I18nViolation], int]:
    """Run all key-parity, empty-leaf, placeholder, script, and English-leak checks."""
    catalogs, violations = load_locale_leaves(locales_dir)
    if "en" not in catalogs:
        return violations, 0

    en_map = catalogs["en"]
    for loc, leaves in catalogs.items():
        for key, text in leaves.items():
            if not text.strip():
                violations.append(I18nViolation(loc, key, "empty-string", "Translation value must not be empty"))
            if UNCLOSED_BRACE_RE.search(text):
                violations.append(I18nViolation(loc, key, "malformed-placeholder", f"Unbalanced braces in {text!r}"))

    for loc in ("hi", "ta"):
        if loc not in catalogs:
            continue
        loc_map = catalogs[loc]
        for key in sorted(set(en_map) - set(loc_map)):
            violations.append(I18nViolation(loc, key, "missing-key", "Key present in en.json is missing"))
        for key in sorted(set(loc_map) - set(en_map)):
            violations.append(I18nViolation(loc, key, "extra-key", "Extra key not present in en.json"))

        for key in sorted(set(en_map) & set(loc_map)):
            en_val, loc_val = en_map[key], loc_map[key]
            en_ph = sorted(PLACEHOLDER_RE.findall(en_val))
            loc_ph = sorted(PLACEHOLDER_RE.findall(loc_val))
            if en_ph != loc_ph:
                violations.append(
                    I18nViolation(
                        loc,
                        key,
                        "placeholder-mismatch",
                        f"Expected placeholders {en_ph}, found {loc_ph}",
                    )
                )
            if key in ALLOWED_NON_NATIVE_KEYS:
                continue
            if loc_val.strip() == en_val.strip() and len(en_val.strip()) > 3:
                violations.append(
                    I18nViolation(loc, key, "untranslated-english-match", f"Matches en.json verbatim: {loc_val!r}")
                )
                continue
            if not _has_native_script(loc_val, loc):
                violations.append(
                    I18nViolation(
                        loc,
                        key,
                        "missing-target-script",
                        f"Expected {loc} native script characters in {loc_val!r}",
                    )
                )
                continue
            stripped = PLACEHOLDER_RE.sub(" ", loc_val)
            if (leak := ENGLISH_SENTENCE_LEAK_RE.search(stripped)) is not None:
                violations.append(
                    I18nViolation(
                        loc,
                        key,
                        "english-sentence-leak",
                        f"Untranslated English phrase {leak.group(0)!r} inside {loc_val!r}",
                    )
                )

    return violations, len(en_map)


def main() -> int:
    """CLI entrypoint for locale parity CI gate."""
    parser = argparse.ArgumentParser(description="Validate VITAL en/hi/ta i18n parity.")
    default_dir = Path(__file__).resolve().parents[2] / "apps" / "mobile" / "src" / "locales"
    parser.add_argument("--locales-dir", type=Path, default=default_dir, help="Path to locales directory")
    args = parser.parse_args()

    violations, leaf_count = validate_i18n_parity(args.locales_dir)
    if violations:
        print(f"FAIL: i18n parity failed with {len(violations)} violation(s):", file=sys.stderr)
        for item in violations:
            print(f"  [{item.locale}] {item.key_path} ({item.rule}): {item.detail}", file=sys.stderr)
        return 1

    print(
        f"PASS: Verified 100% recursive key & placeholder parity across en/hi/ta "
        f"({leaf_count} keys each) with Devanagari/Tamil script coverage."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
