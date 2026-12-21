# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From repo root:
#   uv run scripts/ci/check_hygiene.py
# Or with system Python:
#   python scripts/ci/check_hygiene.py
"""Cross-repo hygiene gate: validate .env.example templates and block hardcoded private IPs/secrets."""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Final

ENV_TEMPLATES: Final[tuple[str, ...]] = (
    ".env.example",
    "apps/mobile/.env.example",
    "apps/admin/.env.example",
)
SOURCE_ROOTS: Final[tuple[str, ...]] = (
    "backend/app",
    "apps/mobile/app",
    "apps/mobile/src",
    "apps/admin/src",
)
SOURCE_EXTS: Final[frozenset[str]] = frozenset({".py", ".ts", ".tsx", ".js", ".jsx", ".mjs"})
IGNORED_PARTS: Final[frozenset[str]] = frozenset({"node_modules", "__pycache__", ".next", "dist"})

PRIVATE_IPV4_LITERAL_RE: Final[re.Pattern[str]] = re.compile(
    r"\b(?:192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
    r"172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})\b"
)
# Matches unescaped prefixes like "192.168." or "10.0." while ignoring regex escapes like r"192\.168\.".
PRIVATE_PREFIX_LITERAL_RE: Final[re.Pattern[str]] = re.compile(
    r"(?<![\\A-Za-z0-9.])(?:192\.168\.|10\.0\.)"
)
REAL_SECRET_RE: Final[re.Pattern[str]] = re.compile(
    r"AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|"
    r"sk_live_[A-Za-z0-9]+|rk_live_[A-Za-z0-9]+|rzp_live_[A-Za-z0-9]+|"
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----"
)


@dataclass(frozen=True, slots=True)
class HygieneFinding:
    """Single hygiene policy violation."""

    rel_path: str
    line_number: int
    category: str
    snippet: str


def check_env_templates(repo_root: Path) -> list[HygieneFinding]:
    """Ensure required .env.example templates exist and contain no real secrets or private IPs."""
    findings: list[HygieneFinding] = []
    for rel_path in ENV_TEMPLATES:
        target = repo_root / rel_path
        if not target.is_file():
            findings.append(
                HygieneFinding(rel_path=rel_path, line_number=0, category="missing-env-template", snippet="File missing")
            )
            continue
        lines = target.read_text(encoding="utf-8").splitlines()
        if not any(line.strip() and not line.strip().startswith("#") for line in lines):
            findings.append(
                HygieneFinding(rel_path=rel_path, line_number=0, category="empty-env-template", snippet="No keys defined")
            )
            continue
        for idx, line in enumerate(lines, start=1):
            if REAL_SECRET_RE.search(line):
                findings.append(
                    HygieneFinding(rel_path=rel_path, line_number=idx, category="real-secret", snippet=line.strip())
                )
            if PRIVATE_IPV4_LITERAL_RE.search(line) or PRIVATE_PREFIX_LITERAL_RE.search(line):
                findings.append(
                    HygieneFinding(rel_path=rel_path, line_number=idx, category="private-ip", snippet=line.strip())
                )
    return findings


def scan_source_file(file_path: Path, repo_root: Path) -> list[HygieneFinding]:
    """Scan one source file for hardcoded private IP literals."""
    rel_posix = file_path.relative_to(repo_root).as_posix()
    findings: list[HygieneFinding] = []
    for idx, line in enumerate(file_path.read_text(encoding="utf-8").splitlines(), start=1):
        if PRIVATE_IPV4_LITERAL_RE.search(line) or PRIVATE_PREFIX_LITERAL_RE.search(line):
            findings.append(
                HygieneFinding(
                    rel_path=rel_posix,
                    line_number=idx,
                    category="private-ip-literal",
                    snippet=line.strip(),
                )
            )
    return findings


def main() -> int:
    """Run env template checks and private IP source scan."""
    repo_root = Path(__file__).resolve().parents[2]
    findings = check_env_templates(repo_root)
    scanned_files = 0

    for rel_dir in SOURCE_ROOTS:
        root_dir = repo_root / rel_dir
        if not root_dir.is_dir():
            findings.append(
                HygieneFinding(rel_path=rel_dir, line_number=0, category="missing-source-dir", snippet="Directory missing")
            )
            continue
        for file_path in sorted(root_dir.rglob("*")):
            if not file_path.is_file() or file_path.suffix not in SOURCE_EXTS:
                continue
            if any(part in IGNORED_PARTS for part in file_path.parts):
                continue
            if file_path.name == "api-generated.d.ts":
                continue
            scanned_files += 1
            findings.extend(scan_source_file(file_path, repo_root))

    if findings:
        print(f"FAIL: Found {len(findings)} hygiene violation(s):")
        for item in findings:
            loc = f"{item.rel_path}:{item.line_number}" if item.line_number > 0 else item.rel_path
            print(f"  {loc} [{item.category}] {item.snippet}")
        return 1

    print(
        f"PASS: Verified {len(ENV_TEMPLATES)} .env.example template(s) and "
        f"scanned {scanned_files} source files with zero hardcoded private IP literals."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
