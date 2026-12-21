# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "fastapi>=0.115.0",
#   "pydantic>=2.10.0",
#   "pydantic-settings>=2.6.0",
#   "sqlalchemy>=2.0.36",
# ]
# ///
# ─── How to run ───
# From repo root (using backend venv or installed backend deps):
#   .\backend\.venv\Scripts\python.exe scripts/ci/check_openapi_sync.py
# Or on POSIX / CI:
#   python scripts/ci/check_openapi_sync.py
"""Verify backend/openapi.json matches FastAPI app.openapi() and generated TS types exist."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Final

EXPECTED_GENERATED_DTS: Final[tuple[str, ...]] = (
    "apps/mobile/src/lib/api-generated.d.ts",
    "apps/admin/src/lib/api-generated.d.ts",
)


def find_path_diffs(live_paths: set[str], committed_paths: set[str]) -> tuple[list[str], list[str]]:
    """Return sorted (added_paths, missing_paths) between live app and committed spec."""
    added = sorted(live_paths - committed_paths)
    missing = sorted(committed_paths - live_paths)
    return added, missing


def verify_generated_dts(repo_root: Path) -> list[str]:
    """Return error descriptions for missing or empty OpenAPI TypeScript outputs."""
    errors: list[str] = []
    for rel_path in EXPECTED_GENERATED_DTS:
        target = repo_root / rel_path
        if not target.is_file():
            errors.append(f"Missing generated OpenAPI TypeScript file: {rel_path}")
            continue
        content = target.read_text(encoding="utf-8")
        if not content.strip():
            errors.append(f"Generated OpenAPI TypeScript file is empty: {rel_path}")
            continue
        if "export interface paths" not in content:
            errors.append(f"Generated file lacks `export interface paths`: {rel_path}")
    return errors


def main() -> int:
    """Compare live FastAPI OpenAPI schema to backend/openapi.json and check TS artifacts."""
    repo_root = Path(__file__).resolve().parents[2]
    backend_root = repo_root / "backend"
    if str(backend_root) not in sys.path:
        sys.path.insert(0, str(backend_root))

    from app.main import app  # noqa: PLC0415

    openapi_path = backend_root / "openapi.json"
    if not openapi_path.is_file():
        print(f"FAIL: Missing committed schema at {openapi_path}", file=sys.stderr)
        return 1

    live_schema = app.openapi()
    committed_schema = json.loads(openapi_path.read_text(encoding="utf-8"))

    live_paths = set(live_schema.get("paths", {}).keys())
    committed_paths = set(committed_schema.get("paths", {}).keys())
    errors: list[str] = []

    if live_schema != committed_schema:
        added, missing = find_path_diffs(live_paths, committed_paths)
        errors.append(
            "backend/openapi.json is out of sync with app.openapi() "
            f"(added paths={added[:10]}, removed paths={missing[:10]}). "
            "Run `python backend/scripts/export_openapi.py`."
        )

    errors.extend(verify_generated_dts(repo_root))

    if errors:
        for err in errors:
            print(f"FAIL: {err}", file=sys.stderr)
        return 1

    print(
        "PASS: backend/openapi.json is in sync "
        f"({len(live_paths)} paths) and {len(EXPECTED_GENERATED_DTS)} generated .d.ts files are valid."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
