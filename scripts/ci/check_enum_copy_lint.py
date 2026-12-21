# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From repo root:
#   uv run scripts/ci/check_enum_copy_lint.py
# Or with system Python:
#   python scripts/ci/check_enum_copy_lint.py
"""Detect banned raw backend enum rendering leaks in apps/mobile (D5 regression gate)."""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Final

SCAN_ROOTS: Final[tuple[str, ...]] = ("apps/mobile/app", "apps/mobile/src")
EXCLUDED_FILES: Final[frozenset[str]] = frozenset(
    {
        "apps/mobile/src/lib/copy.ts",
        "apps/mobile/src/lib/api-generated.d.ts",
        "apps/mobile/src/lib/api/httpClient.ts",
        "apps/mobile/src/lib/api/errors.ts",
    }
)
RAW_ENUM_FIELDS: Final[tuple[str, ...]] = (
    "status",
    "training_style",
    "message_type",
    "activity_type",
    "meal_type",
    "cooking_richness",
    "utensil_preset",
    "post_type",
    "visibility",
    "plan_code",
)
_FIELD_ALT = "|".join(RAW_ENUM_FIELDS)
METHOD_LEAK_RE: Final[re.Pattern[str]] = re.compile(
    rf"(?:(?:\.|\[['\"])(?:{_FIELD_ALT})(?:['\"]\])?|\b[A-Za-z0-9_]+Status)\s*(?:\.\s*replace\s*\(|\.\s*toUpperCase\s*\()"
)
INTERP_STATUS_RE: Final[re.Pattern[str]] = re.compile(
    r"(?:\$\{|\{)\s*[A-Za-z_][A-Za-z0-9_?.]*\.status\s*(?:\}|\b)"
)
STATUS_COMPARE_RE: Final[re.Pattern[str]] = re.compile(r"\.status\s*(?:===?|!==?|\?\.)")


@dataclass(frozen=True, slots=True)
class EnumLeakViolation:
    """Single detected raw enum formatting leak."""

    rel_path: str
    line_number: int
    rule: str
    snippet: str


def scan_file(file_path: Path, repo_root: Path) -> list[EnumLeakViolation]:
    """Scan a single TypeScript file for raw enum rendering leaks."""
    rel_posix = file_path.relative_to(repo_root).as_posix()
    if rel_posix in EXCLUDED_FILES or file_path.suffix not in {".ts", ".tsx"}:
        return []

    violations: list[EnumLeakViolation] = []
    lines = file_path.read_text(encoding="utf-8").splitlines()
    for idx, line in enumerate(lines, start=1):
        stripped = line.strip()
        if stripped.startswith("//"):
            continue
        if METHOD_LEAK_RE.search(line):
            violations.append(
                EnumLeakViolation(
                    rel_path=rel_posix,
                    line_number=idx,
                    rule="raw-enum-transform",
                    snippet=stripped,
                )
            )
        elif INTERP_STATUS_RE.search(line) and not STATUS_COMPARE_RE.search(line):
            violations.append(
                EnumLeakViolation(
                    rel_path=rel_posix,
                    line_number=idx,
                    rule="raw-status-interpolation",
                    snippet=stripped,
                )
            )
    return violations


def main() -> int:
    """Scan mobile app and src trees and fail non-zero if raw enum leaks appear."""
    repo_root = Path(__file__).resolve().parents[2]
    violations: list[EnumLeakViolation] = []
    scanned_files = 0

    for rel_dir in SCAN_ROOTS:
        target_dir = repo_root / rel_dir
        if not target_dir.is_dir():
            print(f"FAIL: Missing scan directory: {rel_dir}", file=sys.stderr)
            return 1
        for file_path in sorted(target_dir.rglob("*")):
            if file_path.is_file() and file_path.suffix in {".ts", ".tsx"}:
                scanned_files += 1
                violations.extend(scan_file(file_path, repo_root))

    if violations:
        print(f"FAIL: Found {len(violations)} raw enum copy leak(s) across {scanned_files} files:")
        for item in violations:
            print(f"  {item.rel_path}:{item.line_number} [{item.rule}] {item.snippet}")
        return 1

    print(f"PASS: Zero raw enum copy leaks across {scanned_files} mobile TS/TSX files.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
