"""Phase 3 Stage A foundation tests: config, flags, densities, seed catalog, 24-nutrient analytics, NL parser, CLI."""

import json
import subprocess
import sys
from pathlib import Path

import pytest

from app.core.config import Settings
from app.core.feature_flags import is_enabled, list_flags
from app.modules.nutrition.densities import (
    HOUSEHOLD_UTENSIL_PRESETS,
    NutritionUnitError,
    get_density_for_food,
    resolve_unit_to_grams,
)
from app.modules.nutrition.nutrient_analytics import (
    SUMMARY_NOTICE,
    NutrientLogItem,
    compute_24_nutrient_summary,
)
from app.modules.nutrition.seed_data import (
    ALL_COMPOSITE_RECIPES,
    ALL_SEED_FOODS,
    CANONICAL_YIELD_FACTORS,
    FOOD_SOURCE_BY_CODE,
    LEGACY_PHASE0_FOOD_NAMES,
    SEED_FOOD_BY_NAME,
    TRACKED_24_NUTRIENT_KEYS,
)
from app.modules.nutrition.voice_parser import parse_meal_text
from scripts.ingest_food_datasets import (
    LicenseGateError,
    deduplicate_food_records,
    load_raw_records,
    normalize_food_record,
    verify_source_license,
)
from scripts.ingest_food_datasets import main as ingest_main


def test_phase3_config_and_feature_flags(test_db_session, monkeypatch):
    db, _ = test_db_session
    dev = Settings()
    assert dev.ifct_commercial_license_verified is False
    assert dev.usda_fdc_api_key is None
    assert dev.off_user_agent.startswith("VITAL/1.0")

    prod = Settings(
        environment="production",
        secret_key="prod-secret-key-at-least-32-characters-long",
        razorpay_webhook_secret="rzp_live_secret_123",
        revenuecat_webhook_auth="rc_live_secret_123",
        cors_origins=["https://app.vital.in"],
        food_provider="usda_curated",
        billing_provider="razorpay",
        razorpay_key_id="rzp_live_key_123",
        razorpay_key_secret="rzp_live_key_sec_123",
        database_url="postgresql+psycopg://u:p@db.example.com:5432/vital",
    )
    assert prod.ifct_commercial_license_verified is False

    flags = {f.key: f for f in list_flags(db)}
    assert {"open_food_facts_lookup", "photo_food_assist_only"} <= set(flags)
    assert is_enabled(db, "open_food_facts_lookup") is True
    assert is_enabled(db, "photo_food_assist_only") is True

    monkeypatch.setenv("VITAL_FEATURE_FLAG_PHOTO_FOOD_ASSIST_ONLY", "false")
    assert is_enabled(db, "photo_food_assist_only") is False


def test_seed_catalog_coverage_legacy_compatibility_and_ifct_gate():
    assert len(ALL_SEED_FOODS) >= 120
    assert len(SEED_FOOD_BY_NAME) == len(ALL_SEED_FOODS)
    barcodes = [f.barcode for f in ALL_SEED_FOODS if f.barcode]
    assert len(barcodes) == len(set(barcodes))
    assert FOOD_SOURCE_BY_CODE["IFCT_2017"].commercial_allowed is False
    assert all(f.source_code != "IFCT_2017" for f in ALL_SEED_FOODS)
    assert len(CANONICAL_YIELD_FACTORS) == 6
    for legacy_name in LEGACY_PHASE0_FOOD_NAMES:
        assert legacy_name in SEED_FOOD_BY_NAME

    assert SEED_FOOD_BY_NAME["Rolled Oats"].nutrient_basis == "raw"
    assert SEED_FOOD_BY_NAME["Cooked White Rice"].nutrient_basis == "cooked"
    assert "iron_mg" in SEED_FOOD_BY_NAME["Dal Tadka"].micronutrients_per_100g
    assert "calcium_mg" in SEED_FOOD_BY_NAME["Curd (Dahi)"].micronutrients_per_100g
    assert "vitamin_b12_mcg" in SEED_FOOD_BY_NAME["Curd (Dahi)"].micronutrients_per_100g
    assert "vitamin_d_mcg" not in SEED_FOOD_BY_NAME["Papad (Roasted)"].available_nutrients

    assert len(ALL_COMPOSITE_RECIPES) >= 10
    for recipe in ALL_COMPOSITE_RECIPES:
        assert recipe.prep_minutes > 0 and recipe.estimated_cost_inr > 0 and len(recipe.ingredients) >= 2
        assert all(ing.food_name in SEED_FOOD_BY_NAME for ing in recipe.ingredients)


@pytest.mark.parametrize(
    ("name", "cat", "expected_density"),
    [
        ("Cooked White Rice", "grains", 0.70), ("Dry Dal", "legumes", 0.75),
        ("Dal Tadka", "legumes", 0.82), ("Whole Milk", "dairy", 1.03),
        ("Buttermilk (Chaas)", "dairy", 1.022), ("Cooking Oil", "fats", 0.92),
        ("Curd (Dahi)", "dairy", 1.04), ("Mixed Vegetable Sabzi", "vegetables", 0.72),
    ],
)
def test_fao_infoods_densities(name: str, cat: str, expected_density: float):
    assert get_density_for_food(name, cat) == pytest.approx(expected_density, abs=1e-4)


def test_resolve_unit_to_grams_utensils_pieces_and_custom_overrides():
    expected_presets = {"small_katori", "medium_bowl", "large_bowl", "cup", "glass", "tbsp", "tsp", "standard_plate_portion"}
    assert expected_presets <= set(HOUSEHOLD_UTENSIL_PRESETS)
    assert resolve_unit_to_grams(1.0, "cup", density_g_per_ml=0.70)[0] == pytest.approx(168.0, abs=0.1)
    assert resolve_unit_to_grams(1.0, "glass", density_g_per_ml=1.03)[0] == pytest.approx(257.5, abs=0.1)
    assert resolve_unit_to_grams(1.0, "tbsp", density_g_per_ml=0.92)[0] == pytest.approx(13.8, abs=0.1)
    assert resolve_unit_to_grams(2.0, "roti")[0] == 80.0
    custom_dal_g, basis = resolve_unit_to_grams(1.0, "katori", density_g_per_ml=0.82, custom_utensils={"small_katori": 150.0})
    assert custom_dal_g == pytest.approx(123.0, abs=0.1) and basis.startswith("custom_utensil:")
    with pytest.raises(NutritionUnitError):
        resolve_unit_to_grams(1.0, "furlong")


def test_24_nutrient_honest_not_available_coverage_and_tul_warnings():
    empty_report = compute_24_nutrient_summary([], targets={}, biological_sex="female")
    assert empty_report.summary_notice == SUMMARY_NOTICE
    assert set(empty_report.by_key) == set(TRACKED_24_NUTRIENT_KEYS)
    assert empty_report.by_key["iron_mg"].target == 29.0
    assert all(e.status == "not_available" and e.consumed is None for e in empty_report.nutrients)

    papad, dal = SEED_FOOD_BY_NAME["Papad (Roasted)"], SEED_FOOD_BY_NAME["Dal Tadka"]
    partial = compute_24_nutrient_summary(
        [
            NutrientLogItem(papad.canonical_name, 100.0, {"energy_kcal": 310.0, "sodium_mg": 1100.0}, papad.available_nutrients),
            NutrientLogItem(dal.canonical_name, 100.0, {"energy_kcal": 118.0, "iron_mg": 1.9, "sodium_mg": 290.0}, dal.available_nutrients),
        ],
        biological_sex="male",
    )
    assert partial.by_key["vitamin_d_mcg"].status == "not_available" and partial.by_key["vitamin_d_mcg"].consumed is None
    assert partial.by_key["iron_mg"].measured_coverage_pct == 50.0 and partial.by_key["iron_mg"].consumed == 1.9
    assert partial.by_key["iron_mg"].top_contributors[0].display_name == "Dal Tadka"

    excess = compute_24_nutrient_summary(
        [
            NutrientLogItem("Iron Supplement", 1.0, {"iron_mg": 60.0, "magnesium_mg": 400.0}, is_supplement=True),
            NutrientLogItem("Salty Broth", 200.0, {"sodium_mg": 2350.0}),
        ]
    )
    assert excess.by_key["iron_mg"].status == "above_ul" and excess.by_key["iron_mg"].tul_warning is not None
    assert excess.by_key["sodium_mg"].status == "above_ul" and excess.by_key["sodium_mg"].tul_warning is not None
    assert excess.by_key["magnesium_mg"].status == "above_ul"


def test_voice_nl_parser_hindi_english_custom_utensils_and_unresolved():
    parsed = parse_meal_text("two rotis, one katori dal tadka, half tbsp ghee and a glass of buttermilk", ALL_SEED_FOODS)
    assert parsed.unresolved_segments == ()
    by_name = {item.food_name: item for item in parsed.items}
    assert set(by_name) == {"Whole Wheat Roti", "Dal Tadka", "Desi Ghee", "Buttermilk (Chaas)"}
    assert by_name["Whole Wheat Roti"].quantity_g == 80.0
    assert by_name["Dal Tadka"].quantity_g == pytest.approx(98.4, abs=0.2)
    assert by_name["Desi Ghee"].quantity_g == pytest.approx(6.82, abs=0.1)
    assert by_name["Buttermilk (Chaas)"].quantity_g == pytest.approx(255.5, abs=0.2)
    assert all(i.confidence_low_g <= i.quantity_g <= i.confidence_high_g for i in parsed.items)

    hindi = parse_meal_text(
        "do boiled eggs + 200g chawal\nek katori sambar, 100g panner, 1 plate unicorn soup",
        ALL_SEED_FOODS,
        custom_utensils={"small_katori": 150.0},
    )
    hindi_map = {item.food_name: item for item in hindi.items}
    assert hindi_map["Whole Egg (Boiled)"].quantity_g == 100.0
    assert hindi_map["Cooked White Rice"].quantity_g == 200.0
    assert hindi_map["Sambar"].quantity_g == pytest.approx(123.0, abs=0.2)
    assert hindi_map["Paneer"].quantity_g == 100.0
    assert hindi.unresolved_segments == ("1 plate unicorn soup",)


def test_ingestion_cli_ifct_license_gate_dedupe_and_barcode_collision(tmp_path: Path, capsys):
    ifct_file = tmp_path / "ifct_sample.json"
    ifct_file.write_text(json.dumps([{"food_name": "IFCT Test Rice", "energy_kcal": 130}]), encoding="utf-8")
    with pytest.raises(LicenseGateError):
        verify_source_license("IFCT_2017", confirm_ifct_commercial_license=False)
    assert ingest_main(["--source", "ifct", "--input", str(ifct_file), "--dry-run"]) != 0
    assert ingest_main(["--source", "ifct", "--input", str(ifct_file), "--confirm-ifct-commercial-license", "--dry-run"]) == 0

    csv_file = tmp_path / "indb.csv"
    csv_file.write_text("food_name,energy_kcal,protein_g\nDal Tadka,118,6.4\n", encoding="utf-8")
    assert len(load_raw_records(csv_file, "INDB")) == 1
    assert ingest_main(["--source", "indb", "--input", str(csv_file), "--dry-run"]) == 0
    summary = json.loads(capsys.readouterr().out.strip().splitlines()[-1])
    assert summary["source"] == "INDB" and summary["dry_run"] is True

    proc = subprocess.run(
        [sys.executable, "scripts/ingest_food_datasets.py", "--source", "ifct", "--input", str(ifct_file)],
        cwd=str(Path(__file__).resolve().parents[1]), capture_output=True, text=True, check=False,
    )
    assert proc.returncode != 0

    usda_rec = normalize_food_record(
        {"description": "Paneer (Cottage Cheese)", "barcode": "8909999000011",
         "foodNutrients": [{"nutrientName": "Energy", "value": 290}, {"nutrientName": "Protein", "value": 16.0}, {"nutrientName": "Calcium, Ca", "value": 215.0}]},
        "USDA_FDC",
    )
    indb_rec = normalize_food_record({"food_name": "Paneer (Cottage Cheese)", "energy_kcal": 265, "protein_g": 18.3, "iron_mg": 0.4}, "INDB")
    off_rec = normalize_food_record(
        {"product_name": "Packaged Almond Milk", "code": "8909999000011",
         "nutriments": {"energy-kcal_100g": 15, "proteins_100g": 0.6, "sodium_100g": 0.06}, "allergens_tags": ["en:tree-nuts"]},
        "OPEN_FOOD_FACTS",
    )
    deduped = deduplicate_food_records([usda_rec, indb_rec, off_rec])
    assert deduped.merged_duplicates_count == 1 and len(deduped.records) == 2
    by_key = {r.normalized_key: r for r in deduped.records}
    paneer = by_key["paneer cottage cheese"]
    assert paneer.source_code == "INDB" and paneer.calories_per_100g == 265.0
    assert paneer.micronutrients_per_100g["calcium_mg"] == 215.0
    assert "dairy" in paneer.allergens and "Cottage Cheese" in paneer.aliases and paneer.barcode == "8909999000011"
    assert by_key["packaged almond milk"].barcode is None and "tree_nuts" in by_key["packaged almond milk"].allergens
    assert len(deduped.barcode_collisions) == 1
