# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From backend/:
#   .\.venv\Scripts\python.exe scripts/ingest_food_datasets.py --source indb --input data/indb.json --dry-run
"""CLI entrypoint for multi-source nutrition dataset validation, normalization, and dedupe."""

import argparse
import csv
import json
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Final

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.modules.nutrition.ingestion import (  # noqa: E402
    SOURCE_PRECEDENCE,
    DedupeReport,
    IngestionFormatError,
    LicenseGateError,
    NormalizedFoodRecord,
    RawFoodMapping,
    canonicalize_food_key,
    deduplicate_food_records,
    extract_aliases,
    extract_allergens,
    normalize_food_record,
    verify_source_license,
)

CLI_SOURCE_TO_CODE: Final[dict[str, str]] = {
    "indb": "INDB",
    "usda": "USDA_FDC",
    "off": "OPEN_FOOD_FACTS",
    "ifct": "IFCT_2017",
}

__all__ = [
    "CLI_SOURCE_TO_CODE",
    "SOURCE_PRECEDENCE",
    "DedupeReport",
    "IngestionFormatError",
    "LicenseGateError",
    "NormalizedFoodRecord",
    "canonicalize_food_key",
    "deduplicate_food_records",
    "extract_aliases",
    "extract_allergens",
    "load_raw_records",
    "main",
    "normalize_food_record",
    "verify_source_license",
]


def _parse_json_payload(raw_text: str) -> list[RawFoodMapping]:
    loaded = json.loads(raw_text)
    if isinstance(loaded, list):
        return loaded
    if isinstance(loaded, dict):
        foods = loaded.get("foods")
        if isinstance(foods, list):
            return foods
        products = loaded.get("products")
        if isinstance(products, list):
            return products
        product = loaded.get("product")
        if isinstance(product, dict):
            return [product]
        return [loaded]
    raise IngestionFormatError("JSON input must be a list or object")


def load_raw_records(input_path: Path, source_code: str) -> tuple[NormalizedFoodRecord, ...]:
    """Load raw records from JSON, JSONL, or CSV and normalize them."""
    if not input_path.exists():
        raise IngestionFormatError(f"Input file not found: {input_path}")
    suffix = input_path.suffix.lower()
    rows: list[RawFoodMapping] = []
    if suffix in {".jsonl", ".ndjson"}:
        rows = [json.loads(line) for line in input_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    elif suffix == ".json":
        rows = _parse_json_payload(input_path.read_text(encoding="utf-8"))
    elif suffix == ".csv":
        with input_path.open("r", encoding="utf-8", newline="") as handle:
            rows = [dict(row) for row in csv.DictReader(handle)]
    else:
        raise IngestionFormatError(f"Unsupported input format: {suffix}")
    return tuple(normalize_food_record(r, source_code) for r in rows)


def main(argv: Sequence[str] | None = None) -> int:
    """CLI entrypoint for multi-source nutrition dataset validation, normalization, and dedupe."""
    parser = argparse.ArgumentParser(description="Ingest and deduplicate VITAL nutrition datasets")
    parser.add_argument("--source", required=True, choices=sorted(CLI_SOURCE_TO_CODE))
    parser.add_argument("--input", required=True, type=Path, help="Path to JSON, JSONL, or CSV dataset")
    parser.add_argument("--output", type=Path, default=None, help="Optional normalized JSON output path")
    parser.add_argument("--confirm-ifct-commercial-license", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    source_code = CLI_SOURCE_TO_CODE[args.source]
    try:
        verify_source_license(source_code, confirm_ifct_commercial_license=args.confirm_ifct_commercial_license)
        records = load_raw_records(args.input, source_code)
    except (LicenseGateError, IngestionFormatError, json.JSONDecodeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    report = deduplicate_food_records(records)
    summary = {
        "source": source_code,
        "dry_run": bool(args.dry_run or args.output is None),
        "input_count": len(records),
        "deduped_count": len(report.records),
        "merged_duplicates": report.merged_duplicates_count,
        "barcode_collisions": list(report.barcode_collisions),
    }
    if args.output is not None and not args.dry_run:
        payload = [
            {
                "canonical_name": r.canonical_name, "source_code": r.source_code, "category": r.category,
                "calories_per_100g": r.calories_per_100g, "protein_g_per_100g": r.protein_g_per_100g,
                "allergens": list(r.allergens), "aliases": list(r.aliases), "barcode": r.barcode,
            }
            for r in report.records
        ]
        args.output.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps(summary))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
