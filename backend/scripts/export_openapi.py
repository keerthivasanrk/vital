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
# From backend/:
#   .\.venv\Scripts\python.exe scripts/export_openapi.py
# Or on POSIX:
#   python scripts/export_openapi.py
"""Export VITAL FastAPI OpenAPI schema deterministically to backend/openapi.json."""

import json
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.main import app  # noqa: E402


def export_openapi(output_path: Path | None = None) -> Path:
    """Serialize FastAPI OpenAPI schema with stable key ordering."""
    target = output_path or (BACKEND_ROOT / "openapi.json")
    schema = app.openapi()
    target.write_text(json.dumps(schema, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return target


if __name__ == "__main__":
    written = export_openapi()
    print(f"Exported OpenAPI schema to {written}")
