# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
# ─── How to run ───
# From repo root:
#   python scripts/ci/check_health_sources.py
# Or via uv:
#   uv run scripts/ci/check_health_sources.py
"""Verify Health Engine v2 source attribution and registry integrity via AST + runtime audit."""

from __future__ import annotations

import ast
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Final

REQUIRED_REF_FIELDS: Final[frozenset[str]] = frozenset(
    {
        "id",
        "org",
        "title",
        "source",
        "url",
        "publication_year",
        "version",
        "licence",
        "intended_population",
        "mapped_rule",
        "evidence_limitation",
        "last_verified_at",
        "reviewer",
        "review_status",
        "review_notes",
        "is_active",
    }
)
TARGET_FN_PREFIXES: Final[tuple[str, ...]] = ("calculate_", "evaluate_", "build_")
EXEMPT_DATACLASSES: Final[frozenset[str]] = frozenset({"InvalidEngineInputError"})


@dataclass(frozen=True, slots=True)
class AuditRow:
    """Single row in the structured CI source-attribution audit table."""

    module: str
    symbol: str
    kind: str
    source_ids: tuple[str, ...]
    status: str


def _extract_string_literals(node: ast.AST) -> list[str]:
    return [
        child.value
        for child in ast.walk(node)
        if isinstance(child, ast.Constant) and isinstance(child.value, str)
    ]


def _is_dataclass(cls_node: ast.ClassDef) -> bool:
    for dec in cls_node.decorator_list:
        if isinstance(dec, ast.Name) and dec.id == "dataclass":
            return True
        if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Name) and dec.func.id == "dataclass":
            return True
    return False


def _dataclass_has_source_ids(cls_node: ast.ClassDef) -> bool:
    return any(
        isinstance(stmt, ast.AnnAssign)
        and isinstance(stmt.target, ast.Name)
        and stmt.target.id == "source_ids"
        for stmt in cls_node.body
    )


def _check_source_ids(
    sids: list[str], *, mod_name: str, context: str, valid_ids: frozenset[str]
) -> tuple[list[str], set[str]]:
    errors: list[str] = []
    cited: set[str] = set()
    for sid in sids:
        cited.add(sid)
        if sid not in valid_ids:
            errors.append(f"{mod_name}: unknown source_id `{sid}` in {context}.")
    return errors, cited


def _scan_file_nodes(
    tree: ast.Module, mod_name: str, valid_ids: frozenset[str]
) -> tuple[list[AuditRow], list[str], set[str]]:
    rows: list[AuditRow] = []
    errors: list[str] = []
    cited_ids: set[str] = set()
    result_classes: set[str] = set()

    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef) and _is_dataclass(node) and node.name not in EXEMPT_DATACLASSES:
            result_classes.add(node.name)
            has_sids = _dataclass_has_source_ids(node)
            if not has_sids:
                errors.append(f"{mod_name}: dataclass `{node.name}` lacks `source_ids` field.")
            rows.append(AuditRow(mod_name, node.name, "dataclass", ("declared",) if has_sids else (), "PASS" if has_sids else "FAIL"))

        if isinstance(node, ast.FunctionDef) and node.name.startswith("_default_") and node.name.endswith("_sources"):
            ids = _extract_string_literals(node)
            if not ids:
                errors.append(f"{mod_name}: helper `{node.name}` yields empty source_ids.")
            errs, cited = _check_source_ids(ids, mod_name=mod_name, context=f"`{node.name}`", valid_ids=valid_ids)
            errors.extend(errs)
            cited_ids.update(cited)
            rows.append(AuditRow(mod_name, node.name, "source-default", tuple(ids), "PASS" if ids and not errs else "FAIL"))

        if (
            isinstance(node, ast.Assign)
            and isinstance(node.value, ast.Dict)
            and any(isinstance(t, ast.Name) and t.id == "CONSTANT_SOURCE_MAP" for t in node.targets)
        ):
            for val in node.value.values:
                errs, cited = _check_source_ids(_extract_string_literals(val), mod_name=mod_name, context="CONSTANT_SOURCE_MAP", valid_ids=valid_ids)
                errors.extend(errs)
                cited_ids.update(cited)

        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
            if node.target.id == "CONSTANT_SOURCE_MAP" and isinstance(node.value, ast.Dict):
                for val in node.value.values:
                    errs, cited = _check_source_ids(_extract_string_literals(val), mod_name=mod_name, context="CONSTANT_SOURCE_MAP", valid_ids=valid_ids)
                    errors.extend(errs)
                    cited_ids.update(cited)
            if node.target.id == "source_ids":
                errs, cited = _check_source_ids(_extract_string_literals(node.value), mod_name=mod_name, context="`source_ids` assignment", valid_ids=valid_ids)
                errors.extend(errs)
                cited_ids.update(cited)

        if isinstance(node, ast.Call):
            if isinstance(node.func, ast.Attribute) and node.func.attr == "append" and isinstance(node.func.value, ast.Name) and node.func.value.id == "source_ids":
                errs, cited = _check_source_ids(_extract_string_literals(node), mod_name=mod_name, context="`source_ids.append`", valid_ids=valid_ids)
                errors.extend(errs)
                cited_ids.update(cited)
            for kw in node.keywords:
                if kw.arg == "source_ids":
                    errs, cited = _check_source_ids(_extract_string_literals(kw.value), mod_name=mod_name, context="`source_ids=`", valid_ids=valid_ids)
                    errors.extend(errs)
                    cited_ids.update(cited)

    for top_node in tree.body:
        if isinstance(top_node, ast.FunctionDef) and top_node.name.startswith(TARGET_FN_PREFIXES):
            has_source_usage = any(
                isinstance(n, ast.Name) and n.id in result_classes | {"AuraPlanExplanations", "TargetExplanation"}
                for n in ast.walk(top_node)
            )
            if not has_source_usage:
                errors.append(f"{mod_name}: `{top_node.name}` does not construct an attributed result object.")
                rows.append(AuditRow(mod_name, top_node.name, "target-fn", (), "FAIL"))

    return rows, errors, cited_ids


def _verify_runtime_smoke(valid_ids: frozenset[str]) -> tuple[list[AuditRow], list[str], set[str]]:
    from app.modules.health import engine

    cons = engine.evaluate_conservative_mode(parq_flagged=True, conditions=["diabetes"])
    bmi = engine.calculate_bmi(weight_kg=70.0, height_cm=172.0, country="IN", waist_cm=82.0)
    qual = engine.calculate_qualitative_body_baseline(country="IN")
    bmr = engine.calculate_bmr(weight_kg=70.0, height_cm=172.0, age_years=30, biological_sex="male")
    tdee = engine.calculate_tdee(bmr_kcal=bmr.bmr_kcal, activity_level="moderately_active")
    env = engine.calculate_calorie_envelope(weight_kg=70.0, bmi=bmi.bmi, tdee_kcal=tdee.tdee_kcal, primary_objective="weight_loss", biological_sex="male", conservative_profile=cons)
    tgt = engine.calculate_nutrition_targets(weight_kg=70.0, bmi=bmi.bmi, tdee_kcal=tdee.tdee_kcal, primary_objective="weight_loss", biological_sex="male", conservative_profile=cons)
    hyd = engine.calculate_hydration_target(70.0, hot_climate=True, exercise_minutes=30, conservative_profile=cons)
    act = engine.calculate_activity_and_sleep_targets(is_conservative=True, goal="weight_loss")
    ready = engine.calculate_readiness_score(7.5, 2, 2, resting_hr_delta=0)
    expl = engine.build_aura_plan_explanations(bmi_result=bmi, bmr_result=bmr, tdee_result=tdee, target_result=tgt, hydration_result=hyd, activity_sleep_result=act, conservative_profile=cons)
    q_expl = engine.build_qualitative_explanations(reason="no_numbers_mode")

    checks: list[tuple[str, str, list[str]]] = [
        ("conservative.py", "evaluate_conservative_mode", cons.source_ids),
        ("body.py", "calculate_bmi", bmi.source_ids),
        ("body.py", "calculate_qualitative_body_baseline", qual.source_ids),
        ("energy.py", "calculate_bmr", bmr.source_ids),
        ("energy.py", "calculate_tdee", tdee.source_ids),
        ("energy.py", "calculate_calorie_envelope", env.source_ids),
        ("nutrition.py", "calculate_nutrition_targets", tgt.source_ids),
        ("hydration_activity.py", "calculate_hydration_target", hyd.source_ids),
        ("hydration_activity.py", "calculate_activity_and_sleep_targets", act.source_ids),
        ("hydration_activity.py", "calculate_readiness_score", ready.source_ids),
    ]
    for card_key, card in expl.items():
        checks.append(("explanations.py", f"build_aura_plan_explanations[{card_key}]", card.source_ids))
    for card_key, card in q_expl.items():
        checks.append(("explanations.py", f"build_qualitative_explanations[{card_key}]", card.source_ids))

    rows: list[AuditRow] = []
    errors: list[str] = []
    seen: set[str] = set()
    for mod_name, symbol, sids in checks:
        bad = [s for s in sids if s not in valid_ids]
        if not sids:
            errors.append(f"{mod_name}: `{symbol}` returned empty source_ids.")
        if bad:
            errors.append(f"{mod_name}: `{symbol}` returned unknown source_ids {bad}.")
        seen.update(sids)
        rows.append(AuditRow(mod_name, symbol, "runtime-target", tuple(sids), "PASS" if sids and not bad else "FAIL"))
    return rows, errors, seen


def main() -> int:
    """Run AST and runtime source-attribution audit on Health Engine v2."""
    repo_root = Path(__file__).resolve().parents[2]
    backend_root = repo_root / "backend"
    if str(backend_root) not in sys.path:
        sys.path.insert(0, str(backend_root))

    from app.modules.health.references import (
        SCIENTIFIC_REFERENCE_IDS,
        SCIENTIFIC_REFERENCES,
    )

    errors: list[str] = []
    seen_ref_ids: set[str] = set()
    for entry in SCIENTIFIC_REFERENCES:
        eid = entry["id"]
        if eid in seen_ref_ids:
            errors.append(f"references.py: duplicate reference id `{eid}`.")
        seen_ref_ids.add(eid)
        missing = REQUIRED_REF_FIELDS - set(entry.keys())
        if missing:
            errors.append(f"references.py: `{eid}` missing fields {sorted(missing)}.")

    engine_dir = backend_root / "app" / "modules" / "health" / "engine"
    if not engine_dir.is_dir():
        print(f"FAIL: Missing health engine package directory at {engine_dir}", file=sys.stderr)
        return 1

    all_rows: list[AuditRow] = []
    cited_ids: set[str] = set()
    for file_path in sorted(engine_dir.glob("*.py")):
        tree = ast.parse(file_path.read_text(encoding="utf-8"), filename=str(file_path))
        rows, ast_errs, ast_cited = _scan_file_nodes(tree, file_path.name, SCIENTIFIC_REFERENCE_IDS)
        all_rows.extend(rows)
        errors.extend(ast_errs)
        cited_ids.update(ast_cited)

    rt_rows, rt_errors, rt_cited = _verify_runtime_smoke(SCIENTIFIC_REFERENCE_IDS)
    all_rows.extend(rt_rows)
    errors.extend(rt_errors)
    cited_ids.update(rt_cited)

    print(f"{'Module':<22} | {'Symbol':<42} | {'Kind':<14} | {'Status':<4} | Source IDs")
    print("-" * 120)
    for row in all_rows:
        print(f"{row.module:<22} | {row.symbol:<42} | {row.kind:<14} | {row.status:<4} | {', '.join(row.source_ids)}")

    if errors:
        print(f"\nFAIL: {len(errors)} source attribution issue(s) found:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(
        f"\nPASS: Audited {len(all_rows)} engine checks against {len(SCIENTIFIC_REFERENCE_IDS)} "
        f"registry entries ({len(cited_ids)} unique source IDs verified in engine/)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
