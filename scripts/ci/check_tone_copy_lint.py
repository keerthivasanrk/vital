# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From repo root:
#   python scripts/ci/check_tone_copy_lint.py
# Or from backend/:
#   python ../scripts/ci/check_tone_copy_lint.py
"""Verify supportive, zero-guilt, zero-FOMO tone across notifications, gamification, and locales."""

from __future__ import annotations

import ast
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Final

BACKEND_SCAN_DIRS: Final[tuple[str, ...]] = (
    "backend/app/modules/platform",
    "backend/app/modules/gamification",
)
MOBILE_COPY_GLOB: Final[str] = "apps/mobile/src/lib/copy*.ts"
MOBILE_LOCALE_FILES: Final[tuple[str, ...]] = (
    "apps/mobile/src/locales/en.json",
    "apps/mobile/src/locales/hi.json",
    "apps/mobile/src/locales/ta.json",
)

BANNED_TONE_RULES: Final[tuple[tuple[str, re.Pattern[str]], ...]] = (
    (
        "guilt-streak-loss",
        re.compile(
            r"(?i)(?<!zero\s)(?<!no\s)(?<!never\s)(?<!without\s)\b(?:"
            r"streak\s+broken|you\s+lost\s+your\s+streak|lost\s+your\s+streak|"
            r"don['’]?t\s+lose\s+your|do\s+not\s+lose\s+your|streak\s+reset|"
            r"broke\s+your\s+streak)\b"
        ),
    ),
    (
        "shame-guilt",
        re.compile(
            r"(?i)(?<!zero\s)(?<!no\s)(?<!never\s)(?<!without\s)\b(?:"
            r"you\s+failed|shame\s+on\s+you|feel\s+guilty|guilt[- ]trip|"
            r"you\s+missed\s+your|falling\s+behind|pathetically|"
            r"lazy\s+today|disappointed\s+in\s+you)\b"
        ),
    ),
    (
        "fomo-coercion",
        re.compile(
            r"(?i)\b(?:"
            r"hurry\s+up|hurry\b|last\s+chance|act\s+now|don['’]?t\s+miss\s+out|"
            r"before\s+it['’]?s\s+gone|running\s+out\s+of\s+time|"
            r"limited\s+time\s+only|everyone\s+else\s+is)\b"
        ),
    ),
    (
        "diet-culture",
        re.compile(
            r"(?i)(?<!non[- ])\b(?:"
            r"burn\s+off|cheat\s+meal|cheat\s+day|earn\s+your\s+food|"
            r"earned\s+this\s+treat|sinful\s+treat|bad\s+food|guilty\s+pleasure|"
            r"starve\s+yourself|no\s+pain\s+no\s+gain|sweat\s+is\s+fat\s+crying|"
            r"punish\s+yourself|bikini\s+body|beach\s+body)\b"
        ),
    ),
    (
        "multilingual-guilt-fomo",
        re.compile(
            r"(?:स्ट्रीक\s*टूट|शर्म\s*आनी\s*चाहिए|आखिरी\s*मौका|चीट\s*मील|आप\s*असफल|पिछड़\s*रहे\s*हैं|"
            r"ஸ்ட்ரீக்\s*முறிந்தது|கடைசி\s*வாய்ப்பு|சீட்\s*மீல்|பின்தங்குகிறீர்கள்)"
        ),
    ),
)


@dataclass(frozen=True, slots=True)
class ToneViolation:
    """Single detected guilt, streak-loss, FOMO, or diet-culture phrase."""

    source: str
    line_number: int
    rule: str
    snippet: str


def scan_text_for_tone_violations(
    text: str, *, source: str = "<input>", line_number: int = 1
) -> list[ToneViolation]:
    """Check one text string against all banned guilt/FOMO/diet-culture patterns."""
    violations: list[ToneViolation] = []
    for rule_name, pattern in BANNED_TONE_RULES:
        if pattern.search(text):
            violations.append(
                ToneViolation(
                    source=source,
                    line_number=line_number,
                    rule=rule_name,
                    snippet=text.strip()[:140],
                )
            )
    return violations


def _scan_python_file(file_path: Path, repo_root: Path) -> list[ToneViolation]:
    rel = file_path.relative_to(repo_root).as_posix()
    tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=rel)
    violations: list[ToneViolation] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            violations.extend(
                scan_text_for_tone_violations(
                    node.value, source=rel, line_number=getattr(node, "lineno", 1)
                )
            )
    return violations


def _iter_json_strings(node: Any, prefix: str = "") -> list[tuple[str, str]]:
    if isinstance(node, str):
        return [(prefix, node)]
    out: list[tuple[str, str]] = []
    if isinstance(node, dict):
        for k, v in node.items():
            path = f"{prefix}.{k}" if prefix else str(k)
            out.extend(_iter_json_strings(v, path))
        return out
    if isinstance(node, list):
        for idx, item in enumerate(node):
            out.extend(_iter_json_strings(item, f"{prefix}[{idx}]"))
    return out


def _scan_locale_json(file_path: Path, repo_root: Path) -> list[ToneViolation]:
    rel = file_path.relative_to(repo_root).as_posix()
    payload = json.loads(file_path.read_text(encoding="utf-8"))
    violations: list[ToneViolation] = []
    for key_path, text in _iter_json_strings(payload):
        violations.extend(scan_text_for_tone_violations(text, source=f"{rel}:{key_path}", line_number=1))
    return violations


def _scan_ts_copy_file(file_path: Path, repo_root: Path) -> list[ToneViolation]:
    rel = file_path.relative_to(repo_root).as_posix()
    violations: list[ToneViolation] = []
    for idx, line in enumerate(file_path.read_text(encoding="utf-8").splitlines(), start=1):
        if line.strip().startswith("//"):
            continue
        violations.extend(scan_text_for_tone_violations(line, source=rel, line_number=idx))
    return violations


def _verify_notification_template_matrix(repo_root: Path) -> list[ToneViolation]:
    backend_root = repo_root / "backend"
    if str(backend_root) not in sys.path:
        sys.path.insert(0, str(backend_root))
    from app.modules.platform.notification_template_copy import NOTIFICATION_COPY
    from app.modules.platform.notification_templates import (
        SUPPORTED_LANGUAGES,
        SUPPORTED_TONES,
        NotificationCategory,
    )

    violations: list[ToneViolation] = []
    for cat in NotificationCategory:
        cat_map = NOTIFICATION_COPY.get(cat.value, {})
        for lang in SUPPORTED_LANGUAGES:
            lang_map = cat_map.get(lang, {})
            for tone in SUPPORTED_TONES:
                pair = lang_map.get(tone)
                if not pair or not pair[0].strip() or not pair[1].strip():
                    violations.append(
                        ToneViolation(
                            source=f"notification_template_copy:{cat.value}.{lang}.{tone}",
                            line_number=1,
                            rule="missing-localized-template",
                            snippet="Missing or empty title/body",
                        )
                    )
                    continue
                for text in pair:
                    violations.extend(
                        scan_text_for_tone_violations(
                            text,
                            source=f"notification_template_copy:{cat.value}.{lang}.{tone}",
                            line_number=1,
                        )
                    )
    return violations


def run_tone_copy_lint(repo_root: Path | None = None) -> tuple[list[ToneViolation], int]:
    """Scan backend notification/gamification modules and mobile copy/locales."""
    root = repo_root or Path(__file__).resolve().parents[2]
    violations: list[ToneViolation] = []
    scanned = 0

    for rel_dir in BACKEND_SCAN_DIRS:
        target = root / rel_dir
        for py_file in sorted(target.glob("*.py")):
            scanned += 1
            violations.extend(_scan_python_file(py_file, root))

    for ts_file in sorted(root.glob(MOBILE_COPY_GLOB)):
        scanned += 1
        violations.extend(_scan_ts_copy_file(ts_file, root))

    for rel_locale in MOBILE_LOCALE_FILES:
        loc_path = root / rel_locale
        if loc_path.is_file():
            scanned += 1
            violations.extend(_scan_locale_json(loc_path, root))

    violations.extend(_verify_notification_template_matrix(root))
    return violations, scanned


def main() -> int:
    """Run tone/copy lint across backend notification/gamification and mobile copy/locales."""
    violations, scanned = run_tone_copy_lint()
    if violations:
        print(f"FAIL: Found {len(violations)} tone/copy lint violation(s) across {scanned} files:")
        for v in violations:
            print(f"  {v.source}:{v.line_number} [{v.rule}] {v.snippet}")
        return 1
    print(f"PASS: Zero guilt/FOMO/diet-culture copy leaks across {scanned} backend & mobile files.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
