# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "pillow>=11.0.0",
# ]
# ///
"""Deterministic CI benchmark for VITAL FUEL v2 food intelligence pipeline."""

from __future__ import annotations

import io
import json
import sys
from pathlib import Path
from typing import Any

from PIL import Image


def _build_synthetic_image(kind: str) -> bytes:
    if kind == "resolution_too_low":
        img = Image.new("RGB", (32, 32), (120, 120, 120))
    elif kind == "too_dark":
        img = Image.new("RGB", (128, 128), (12, 12, 12))
    elif kind == "overexposed":
        img = Image.new("RGB", (128, 128), (250, 250, 250))
    elif kind == "flat_frame":
        img = Image.new("RGB", (128, 128), (128, 128, 128))
    elif kind == "blurry":
        img = Image.new("RGB", (128, 128), (128, 128, 128))
        for x in range(128):
            val = 60 + x
            for y in range(128):
                img.putpixel((x, y), (val, val, val))
    else:
        raise ValueError(f"Unknown synthetic image kind: {kind}")
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def _eval_bowl_case(
    case: dict[str, Any],
    *,
    all_foods: tuple[Any, ...],
    match_fn: Any,
    bowl_fn: Any,
    tier_fn: Any,
    gram_errors: list[float],
    gram_pct_errors: list[float],
) -> tuple[bool, str]:
    matched, _ = match_fn(case["detected_hint"], all_foods)
    bowl = bowl_fn(
        mode=case["bowl_mode"],
        density_g_per_ml=case["density_g_per_ml"],
        fill_ratio=case["fill_ratio"],
        utensil_preset=case["utensil_preset"],
        top_diameter_cm=case.get("top_diameter_cm"),
        bottom_diameter_cm=case.get("bottom_diameter_cm"),
        height_cm=case.get("height_cm"),
        depth_volume_ml=case.get("depth_volume_ml"),
    )
    tier = tier_fn(
        case["density_g_per_ml"],
        case["utensil_preset"],
        case["fill_ratio"],
        case["portion_tier"],
        personalized_g=case.get("personalized_g"),
    )
    bowl_ok = bowl.confidence_low_g <= bowl.estimated_weight_g <= bowl.confidence_high_g
    tier_ok = tier.low_g <= tier.est_g <= tier.high_g
    food_ok = matched is not None and matched.canonical_name == case["expected_food_name"]
    label_ok = tier.tier_label == case["expected_tier_label"]

    g_err = abs(tier.est_g - case["expected_tier_g"])
    gram_errors.append(g_err)
    gram_pct_errors.append((g_err / max(1.0, case["expected_tier_g"])) * 100.0)
    b_err = abs(bowl.estimated_weight_g - case["expected_bowl_g"])
    gram_errors.append(b_err)
    gram_pct_errors.append((b_err / max(1.0, case["expected_bowl_g"])) * 100.0)

    passed = bowl_ok and tier_ok and food_ok and label_ok and g_err <= 1.0 and b_err <= 1.0
    return passed, f"food={matched.canonical_name if matched else None} tier={tier.est_g}g [{tier.low_g},{tier.high_g}]"


def _eval_nl_case(
    case: dict[str, Any],
    *,
    all_foods: tuple[Any, ...],
    parse_fn: Any,
    gram_errors: list[float],
    gram_pct_errors: list[float],
    kcal_errors: list[float],
    kcal_pct_errors: list[float],
) -> tuple[bool, str]:
    res = parse_fn(case["text"], all_foods)
    foods = [it.food_name for it in res.items]
    total_g = round(sum(it.quantity_g for it in res.items), 2)
    range_ok = all(it.confidence_low_g <= it.quantity_g <= it.confidence_high_g for it in res.items)
    g_err = abs(total_g - case["expected_total_g"])
    k_err = abs(res.total_calories - case["expected_total_kcal"])
    gram_errors.append(g_err)
    gram_pct_errors.append((g_err / max(1.0, case["expected_total_g"])) * 100.0)
    kcal_errors.append(k_err)
    kcal_pct_errors.append((k_err / max(1.0, case["expected_total_kcal"])) * 100.0)

    oil_ok = True
    if "expected_added_oil_g" in case:
        actual_oil = round(sum(it.added_oil_g for it in res.items), 2)
        oil_ok = abs(actual_oil - case["expected_added_oil_g"]) <= 0.1

    passed = (
        foods == case["expected_foods"]
        and len(res.unresolved_segments) == case["expected_unresolved_count"]
        and range_ok
        and oil_ok
        and g_err <= 1.0
        and k_err <= 2.0
    )
    return passed, f"items={foods} g={total_g} kcal={res.total_calories}"


def _eval_ocr_case(
    case: dict[str, Any],
    *,
    ocr_fn: Any,
    field_hits: list[bool],
) -> tuple[bool, str]:
    out = ocr_fn(case["raw_text"])
    expected_map: dict[str, float] = case["expected_per_100g"]
    per100 = out["per_100g"]
    all_fields_ok = True
    for key, target_val in expected_map.items():
        actual = per100.get(key)
        hit = actual is not None and abs(float(actual) - float(target_val)) <= 1.5
        field_hits.append(hit)
        all_fields_ok = all_fields_ok and hit

    basis_ok = out["basis"] == case["expected_basis"]
    srv_ok = out["serving_size_g"] == case["expected_serving_size_g"]
    conf_ok = out["confidence_flags"]["overall_confidence"] == case["expected_confidence"]
    return all_fields_ok and basis_ok and srv_ok and conf_ok, f"basis={out['basis']} conf={out['confidence_flags']['overall_confidence']}"


def _eval_image_case(
    case: dict[str, Any],
    *,
    analyze_fn: Any,
    demo_cls: Any,
    hint_cls: Any,
) -> tuple[bool, str]:
    img_bytes = _build_synthetic_image(case["synthetic_kind"])
    analysis = analyze_fn(img_bytes)
    ctx = {"quality_ok": analysis["quality_ok"], "failure_reason": analysis["failure_reason"]}
    demo_out = demo_cls().recognize(img_bytes, None, ctx)
    hint_out = hint_cls().recognize(img_bytes, None, ctx)
    no_hallucination = (
        demo_out.status == "no_food_detected"
        and len(demo_out.items) == 0
        and hint_out.status == "no_food_detected"
        and len(hint_out.items) == 0
    )
    passed = (
        analysis["quality_ok"] is case["expected_quality_ok"]
        and analysis["failure_reason"] == case["expected_failure_reason"]
        and no_hallucination
    )
    return passed, f"reason={analysis['failure_reason']} items={len(demo_out.items)}"


def main() -> int:
    """Execute deterministic food intelligence benchmark and enforce regression thresholds."""
    repo_root = Path(__file__).resolve().parents[2]
    backend_root = repo_root / "backend"
    if str(backend_root) not in sys.path:
        sys.path.insert(0, str(backend_root))

    from app.modules.nutrition.calculator import estimate_bowl_weight
    from app.modules.nutrition.label_ocr import parse_nutrition_label_ocr
    from app.modules.nutrition.seed_data import ALL_SEED_FOODS
    from app.modules.nutrition.text_matching import match_food_entry
    from app.modules.nutrition.voice_parser import parse_meal_text
    from app.modules.verification.image_checks import analyze_image_bytes
    from app.modules.verification.portion_tiers import estimate_portion_with_tier
    from app.modules.verification.providers import CatalogHintFoodProvider, DemoFoodProvider

    manifest_path = backend_root / "tests" / "fixtures" / "food_benchmark_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    cases: list[dict[str, Any]] = manifest["cases"]
    thresholds: dict[str, float] = manifest["thresholds"]

    gram_errors: list[float] = []
    gram_pct_errors: list[float] = []
    kcal_errors: list[float] = []
    kcal_pct_errors: list[float] = []
    ocr_hits: list[bool] = []
    rejection_hits: list[bool] = []
    results: list[tuple[str, str, bool, str]] = []

    for case in cases:
        cat = case["category"]
        if cat == "bowl_portion_tiering":
            ok, detail = _eval_bowl_case(
                case, all_foods=ALL_SEED_FOODS, match_fn=match_food_entry,
                bowl_fn=estimate_bowl_weight, tier_fn=estimate_portion_with_tier,
                gram_errors=gram_errors, gram_pct_errors=gram_pct_errors,
            )
        elif cat == "voice_nl_parsing":
            ok, detail = _eval_nl_case(
                case, all_foods=ALL_SEED_FOODS, parse_fn=parse_meal_text,
                gram_errors=gram_errors, gram_pct_errors=gram_pct_errors,
                kcal_errors=kcal_errors, kcal_pct_errors=kcal_pct_errors,
            )
        elif cat == "label_ocr_parsing":
            ok, detail = _eval_ocr_case(case, ocr_fn=parse_nutrition_label_ocr, field_hits=ocr_hits)
        elif cat == "image_quality_rejection":
            ok, detail = _eval_image_case(
                case, analyze_fn=analyze_image_bytes,
                demo_cls=DemoFoodProvider, hint_cls=CatalogHintFoodProvider,
            )
            rejection_hits.append(ok)
        else:
            ok, detail = False, f"Unknown category {cat}"
        results.append((case["id"], cat, ok, detail))

    total = len(results)
    passed_count = sum(1 for _, _, ok, _ in results if ok)
    pass_rate = passed_count / max(1, total)
    gram_mae = sum(gram_errors) / max(1, len(gram_errors))
    gram_mape = sum(gram_pct_errors) / max(1, len(gram_pct_errors))
    kcal_mae = sum(kcal_errors) / max(1, len(kcal_errors))
    kcal_mape = sum(kcal_pct_errors) / max(1, len(kcal_pct_errors))
    ocr_acc = sum(1 for h in ocr_hits if h) / max(1, len(ocr_hits))
    rej_rate = sum(1 for h in rejection_hits if h) / max(1, len(rejection_hits))

    print("Benchmark Scope: Curated Synthetic/Proxy Benchmark (NOT a 500-photo real-world camera study)")
    for cid, cat, ok, detail in results:
        print(f"  [{'PASS' if ok else 'FAIL'}] {cid} ({cat}): {detail}")
    print(
        f"Summary: cases={passed_count}/{total} ({pass_rate * 100:.1f}%) | "
        f"gram_MAE={gram_mae:.3f}g gram_MAPE={gram_mape:.3f}% | "
        f"kcal_MAE={kcal_mae:.3f} kcal_MAPE={kcal_mape:.3f}% | "
        f"ocr_acc={ocr_acc * 100:.1f}% | bad_image_rejection={rej_rate * 100:.1f}%"
    )

    failures: list[str] = []
    if pass_rate < thresholds["min_overall_pass_rate"]:
        failures.append(f"overall pass_rate {pass_rate:.3f} < {thresholds['min_overall_pass_rate']}")
    if gram_mae > thresholds["max_gram_mae"]:
        failures.append(f"gram_MAE {gram_mae:.3f} > {thresholds['max_gram_mae']}")
    if gram_mape > thresholds["max_gram_mape_pct"]:
        failures.append(f"gram_MAPE {gram_mape:.3f}% > {thresholds['max_gram_mape_pct']}%")
    if kcal_mae > thresholds["max_kcal_mae"]:
        failures.append(f"kcal_MAE {kcal_mae:.3f} > {thresholds['max_kcal_mae']}")
    if kcal_mape > thresholds["max_kcal_mape_pct"]:
        failures.append(f"kcal_MAPE {kcal_mape:.3f}% > {thresholds['max_kcal_mape_pct']}%")
    if ocr_acc < thresholds["min_ocr_field_accuracy"]:
        failures.append(f"ocr_acc {ocr_acc:.3f} < {thresholds['min_ocr_field_accuracy']}")
    if rej_rate < thresholds["min_quality_rejection_rate"]:
        failures.append(f"rejection_rate {rej_rate:.3f} < {thresholds['min_quality_rejection_rate']}")

    if failures:
        print("FAIL: Benchmark regression detected: " + "; ".join(failures), file=sys.stderr)
        return 1
    print("PASS: All deterministic food pipeline benchmark thresholds satisfied.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
