"""Phase 3 Stage B1 integration tests: catalog licensing, search, utensils, meals, summary, health reset, DPDP, Alembic."""

from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

from app.core.config import get_settings
from app.modules.nutrition.models import (
    Food,
    FoodAlias,
    FoodErrorReport,
    FoodNutrient,
    FoodSource,
    Meal,
    MealPlan,
    MealPlanItem,
    NutritionChallengeLog,
    Recipe,
    SupplementAndFastingLog,
    UserUtensilPreset,
)
from app.modules.nutrition.service import seed_food_catalog


def _register(client, email: str, name: str = "Aarav", *, sex: str = "female") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1996-05-14",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    headers = {"Authorization": f"Bearer {res.json()['access_token']}"}
    assert client.put("/api/v1/users/me", headers=headers, json={"biological_sex": sex}).status_code == 200
    return res.json()["user_id"], headers


def test_phase3_alembic_roundtrip_on_isolated_sqlite(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "phase3_roundtrip.db"
    backend_dir = Path(__file__).resolve().parents[1]
    monkeypatch.setenv("VITAL_DATABASE_URL", f"sqlite:///{db_file}")
    get_settings.cache_clear()

    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_file}")

    phase3_tables = {
        "user_utensil_presets",
        "food_error_reports",
        "meal_plans",
        "meal_plan_items",
        "nutrition_challenge_logs",
        "supplement_and_fasting_logs",
    }
    try:
        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert phase3_tables.issubset(set(insp.get_table_names()))
        assert {"verified", "allergens", "available_nutrients", "serving_options", "moderation_status", "created_by_user_id"}.issubset(
            {c["name"] for c in insp.get_columns("foods")}
        )
        assert {"shared_servings", "consumed_fraction", "is_fasting_day", "entry_metadata"}.issubset(
            {c["name"] for c in insp.get_columns("meals")}
        )
        assert {"unit", "serving_count", "added_oil_g", "method_tag"}.issubset(
            {c["name"] for c in insp.get_columns("meal_items")}
        )
        assert {"is_curated_template", "cooking_richness", "dietary_tags", "prep_minutes"}.issubset(
            {c["name"] for c in insp.get_columns("recipes")}
        )
        eng.dispose()

        command.downgrade(cfg, "b9e2c4a1f803")
        eng = create_engine(f"sqlite:///{db_file}")
        insp = inspect(eng)
        assert not (phase3_tables & set(insp.get_table_names()))
        assert "moderation_status" not in {c["name"] for c in insp.get_columns("foods")}
        assert "shared_servings" not in {c["name"] for c in insp.get_columns("meals")}
        assert "added_oil_g" not in {c["name"] for c in insp.get_columns("meal_items")}
        assert "is_curated_template" not in {c["name"] for c in insp.get_columns("recipes")}
        eng.dispose()

        command.upgrade(cfg, "head")
        eng = create_engine(f"sqlite:///{db_file}")
        assert phase3_tables.issubset(set(inspect(eng).get_table_names()))
        eng.dispose()
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_ifct_excluded_and_phonetic_filters_and_food_detail(client, test_db_session):
    db, _ = test_db_session
    seed_food_catalog(db)
    ifct_src = db.query(FoodSource).filter(FoodSource.code == "IFCT_2017").one()
    assert ifct_src.commercial_allowed is False

    ifct_food = Food(
        source_id=ifct_src.id,
        canonical_name="IFCT Secret Millet",
        category="grains",
        is_indian_dish=True,
        default_serving_g=100.0,
        density_g_per_ml=0.72,
        dietary_tags=["vegetarian", "jain_safe"],
        nutrient_basis="cooked",
        is_active=True,
        verified=True,
        moderation_status="approved",
        available_nutrients=["energy_kcal", "protein_g", "carbs_g", "fat_g", "fibre_g"],
        serving_options={"small_katori": 86.4},
    )
    db.add(ifct_food)
    db.flush()
    db.add(
        FoodNutrient(
            food_id=ifct_food.id,
            calories_per_100g=120.0,
            protein_g_per_100g=3.5,
            carbs_g_per_100g=24.0,
            fat_g_per_100g=1.0,
            fibre_g_per_100g=2.5,
        )
    )
    db.add(FoodAlias(food_id=ifct_food.id, alias_name="ifct_curd", region_or_language="ta-IN"))
    db.commit()

    # Unlicensed IFCT_2017 food must be excluded across search, offline catalog, and detail
    ifct_search = client.get("/api/v1/nutrition/foods/search?q=IFCT%20Secret%20Millet")
    assert ifct_search.status_code == 200
    assert ifct_search.json()["items"] == []

    alias_search = client.get("/api/v1/nutrition/foods/search?q=ifct_curd")
    assert alias_search.status_code == 200
    assert all(item["id"] != ifct_food.id for item in alias_search.json()["items"])

    offline = client.get("/api/v1/nutrition/offline-catalog")
    assert offline.status_code == 200
    off_body = offline.json()
    assert len(off_body["foods"]) >= 120
    assert all(item["id"] != ifct_food.id for item in off_body["foods"])
    assert all(src["code"] != "IFCT_2017" for src in off_body["sources"])

    assert client.get(f"/api/v1/nutrition/foods/{ifct_food.id}").status_code == 404

    # Phonetic & localized search resolves Curd (Dahi) for curd, dahi, and thayir
    curd_id: str | None = None
    for q in ("curd", "dahi", "thayir"):
        res = client.get(f"/api/v1/nutrition/foods/search?q={q}")
        assert res.status_code == 200
        names = [item["canonical_name"] for item in res.json()["items"]]
        assert "Curd (Dahi)" in names
        if curd_id is None:
            curd_id = next(item["id"] for item in res.json()["items"] if item["canonical_name"] == "Curd (Dahi)")

    # jain_only & fasting_ok filters
    jain_items = client.get("/api/v1/nutrition/foods/search?jain_only=true&limit=200").json()["items"]
    assert len(jain_items) > 10
    assert all({"jain_safe", "jain"} & set(item["dietary_tags"]) for item in jain_items)
    jain_names = {item["canonical_name"] for item in jain_items}
    assert "Curd (Dahi)" in jain_names
    assert "Chicken Breast (Cooked)" not in jain_names
    assert "Aloo Paratha" not in jain_names

    fasting_items = client.get("/api/v1/nutrition/foods/search?fasting_ok=true&limit=200").json()["items"]
    fasting_names = {item["canonical_name"] for item in fasting_items}
    assert {"Sabudana Khichdi", "Roasted Makhana (Fox Nuts)", "Banana"}.issubset(fasting_names)
    assert "Whole Wheat Roti" not in fasting_names

    # Food detail 24-nutrient map & source provenance
    detail = client.get(f"/api/v1/nutrition/foods/{curd_id}")
    assert detail.status_code == 200
    dbody = detail.json()
    assert dbody["canonical_name"] == "Curd (Dahi)"
    assert dbody["source"]["code"] == "INDB"
    assert dbody["source"]["commercial_allowed"] is True
    assert len(dbody["nutrients_24"]) == 24
    by_nkey = {n["key"]: n for n in dbody["nutrients_24"]}
    assert by_nkey["calcium_mg"]["available"] is True
    assert by_nkey["calcium_mg"]["value_per_100g"] == 121.0
    assert by_nkey["vitamin_d_mcg"]["available"] is False
    assert by_nkey["vitamin_d_mcg"]["value_per_100g"] is None


def test_utensils_persistence_and_deterministic_meal_math(client):
    _, h = _register(client, "utensils_b1@vital.in")

    initial = client.get("/api/v1/nutrition/utensils", headers=h)
    assert initial.status_code == 200
    assert initial.json()["volumes_ml"]["small_katori"] == 120.0

    upd = client.put(
        "/api/v1/nutrition/utensils",
        headers=h,
        json={"presets": [{"utensil_key": "small_katori", "label": "Steel Katori", "volume_ml": 150.0}]},
    )
    assert upd.status_code == 200
    assert upd.json()["volumes_ml"]["small_katori"] == 150.0

    persisted = client.get("/api/v1/nutrition/utensils", headers=h).json()
    katori_preset = next(p for p in persisted["presets"] if p["utensil_key"] == "small_katori")
    assert katori_preset["volume_ml"] == 150.0
    assert katori_preset["label"] == "Steel Katori"
    assert katori_preset["is_customized"] is True

    dal = next(
        i
        for i in client.get("/api/v1/nutrition/foods/search?q=Dal%20Tadka").json()["items"]
        if i["canonical_name"] == "Dal Tadka"
    )
    # 2 * 150 mL * 0.82 g/mL = 246.0 g pot; shared_servings=2, consumed_fraction=1.0 => 123.0 g
    # added_oil_g=5 => 2.5 g oil; Dal 123g (145.14 kcal, 7.87 P, 18.70 C, 4.43 F, 4.67 Fib) + 2.5g oil (22.10 kcal, 2.50 F)
    meal_res = client.post(
        "/api/v1/nutrition/meals",
        headers=h,
        json={
            "meal_type": "lunch",
            "input_method": "text",
            "cooking_richness": "standard",
            "shared_servings": 2,
            "consumed_fraction": 1.0,
            "items": [
                {
                    "food_id": dal["id"],
                    "display_name": "Dal Tadka",
                    "unit": "small_katori",
                    "serving_count": 2,
                    "added_oil_g": 5,
                }
            ],
        },
    )
    assert meal_res.status_code == 201, meal_res.text
    meal = meal_res.json()
    assert meal["shared_servings"] == 2.0
    assert meal["consumed_fraction"] == 1.0
    assert len(meal["items"]) == 1
    item = meal["items"][0]
    assert item["unit"] == "small_katori"
    assert item["serving_count"] == 2.0
    assert item["quantity_g"] == 123.0
    assert item["added_oil_g"] == 2.5
    assert meal["total_calories"] == pytest.approx(167.24, abs=0.05)
    assert meal["total_protein_g"] == pytest.approx(7.87, abs=0.05)
    assert meal["total_carbs_g"] == pytest.approx(18.70, abs=0.05)
    assert meal["total_fat_g"] == pytest.approx(6.93, abs=0.05)
    assert meal["total_fibre_g"] == pytest.approx(4.67, abs=0.05)


def test_meal_crud_copy_yesterday_and_save_as_recipe(client, test_db_session):
    _, SessionLocal = test_db_session
    u1_id, h1 = _register(client, "meal_life@vital.in")
    _, h2 = _register(client, "meal_other@vital.in")

    dal = next(
        i
        for i in client.get("/api/v1/nutrition/foods/search?q=Dal%20Tadka").json()["items"]
        if i["canonical_name"] == "Dal Tadka"
    )
    created = client.post(
        "/api/v1/nutrition/meals",
        headers=h1,
        json={
            "meal_type": "lunch",
            "input_method": "text",
            "cooking_richness": "standard",
            "items": [
                {
                    "food_id": dal["id"],
                    "display_name": "Dal Tadka",
                    "quantity_g": 200,
                    "added_oil_g": 5,
                }
            ],
        },
    )
    assert created.status_code == 201
    meal_id = created.json()["id"]
    orig_kcal = created.json()["total_calories"]

    # Owner scoping: u2 cannot read, update, or delete u1's meal
    assert client.get(f"/api/v1/nutrition/meals/{meal_id}", headers=h2).status_code == 404
    assert client.delete(f"/api/v1/nutrition/meals/{meal_id}", headers=h2).status_code == 404

    detail = client.get(f"/api/v1/nutrition/meals/{meal_id}", headers=h1)
    assert detail.status_code == 200
    assert detail.json()["items"][0]["quantity_g"] == 200.0

    # Edit meal richness and consumed_fraction
    edited = client.put(
        f"/api/v1/nutrition/meals/{meal_id}",
        headers=h1,
        json={"cooking_richness": "restaurant_rich", "consumed_fraction": 0.5},
    )
    assert edited.status_code == 200
    assert edited.json()["consumed_fraction"] == 0.5
    assert edited.json()["total_calories"] < orig_kcal
    assert edited.json()["items"][0]["quantity_g"] == 100.0

    # Save meal as recipe and list recipes
    saved_recipe = client.post(
        f"/api/v1/nutrition/meals/{meal_id}/save-as-recipe",
        headers=h1,
        json={"name": "Home Dal Recipe", "servings": 1, "dietary_tags": ["vegetarian", "jain_safe"]},
    )
    assert saved_recipe.status_code == 201
    rec_body = saved_recipe.json()
    assert rec_body["name"] == "Home Dal Recipe"
    assert rec_body["nutrition_summary"]["per_serving"]["calories"] > 0
    assert len(rec_body["ingredients"]) == 2  # Dal Tadka + Cooking Oil

    user_recipes = client.get("/api/v1/nutrition/recipes?include_curated=false", headers=h1).json()["items"]
    assert [r["name"] for r in user_recipes] == ["Home Dal Recipe"]
    all_recipes = client.get("/api/v1/nutrition/recipes?include_curated=true&dietary_tag=jain", headers=h1).json()["items"]
    assert len(all_recipes) >= 2
    assert any(r["is_curated_template"] for r in all_recipes)

    # Seed yesterday meal in Asia/Kolkata local day and test copy-yesterday
    tz = ZoneInfo("Asia/Kolkata")
    local_yesterday = datetime.now(tz).date() - timedelta(days=1)
    y_utc = datetime.combine(local_yesterday, time(13, 0), tzinfo=tz).astimezone(UTC)
    with SessionLocal() as db:
        y_meal = Meal(
            user_id=u1_id,
            meal_type="dinner",
            input_method="text",
            total_calories=320.0,
            total_protein_g=14.0,
            total_carbs_g=40.0,
            total_fat_g=10.0,
            total_fibre_g=6.0,
            logged_at=y_utc,
        )
        db.add(y_meal)
        db.commit()
        y_meal_id = y_meal.id

    copied = client.post(
        "/api/v1/nutrition/meals/copy-yesterday",
        headers={**h1, "Idempotency-Key": "copy-yest-b1"},
        json={"meal_type": "dinner"},
    )
    assert copied.status_code == 200
    cbody = copied.json()
    assert cbody["source_date"] == str(local_yesterday)
    assert cbody["copied_count"] == 1
    assert cbody["meals"][0]["meal_type"] == "dinner"
    assert cbody["meals"][0]["entry_metadata"]["copied_from_meal_id"] == y_meal_id

    replayed = client.post(
        "/api/v1/nutrition/meals/copy-yesterday",
        headers={**h1, "Idempotency-Key": "copy-yest-b1"},
        json={"meal_type": "dinner"},
    )
    assert replayed.status_code == 200
    assert replayed.json()["meals"][0]["id"] == cbody["meals"][0]["id"]

    # Delete original meal
    deleted = client.delete(f"/api/v1/nutrition/meals/{meal_id}", headers=h1)
    assert deleted.status_code == 200 and deleted.json()["deleted"] is True
    assert client.get(f"/api/v1/nutrition/meals/{meal_id}", headers=h1).status_code == 404


def test_daily_summary_honest_not_available_zero_and_tul_warnings(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, h = _register(client, "summary_b1@vital.in")

    papad = next(
        i
        for i in client.get("/api/v1/nutrition/foods/search?q=Papad").json()["items"]
        if i["canonical_name"] == "Papad (Roasted)"
    )
    rice = next(
        i
        for i in client.get("/api/v1/nutrition/foods/search?q=Cooked%20White%20Rice").json()["items"]
        if i["canonical_name"] == "Cooked White Rice"
    )
    assert client.post(
        "/api/v1/nutrition/meals",
        headers=h,
        json={
            "meal_type": "lunch",
            "input_method": "text",
            "items": [
                {"food_id": papad["id"], "display_name": "Papad (Roasted)", "quantity_g": 100},
                {"food_id": rice["id"], "display_name": "Cooked White Rice", "quantity_g": 100},
            ],
        },
    ).status_code == 201

    summary = client.get("/api/v1/nutrition/daily-summary", headers=h).json()
    assert 0.0 < summary["measured_coverage_pct"] < 100.0
    assert summary["unmeasured_nutrients_count"] > 0
    assert summary["has_tul_warnings"] is False
    assert summary["tul_warnings"] == []

    by_key = {row["key"]: row for row in summary["micronutrients_detail"]}
    # Vitamin D is not measured in Papad or Rice -> strictly not_available (never 0)
    assert by_key["vitamin_d_mcg"]["status"] == "not_available"
    assert by_key["vitamin_d_mcg"]["available"] is False
    assert by_key["vitamin_d_mcg"]["intake"] is None
    assert by_key["vitamin_d_mcg"]["consumed"] is None
    assert by_key["vitamin_d_mcg"]["measured_coverage_pct"] == 0.0

    # Added sugar is explicitly reported as 0.0 g in Rice -> genuine 0 (not "not_available")
    assert by_key["added_sugar_g"]["status"] == "on_track"
    assert by_key["added_sugar_g"]["available"] is True
    assert by_key["added_sugar_g"]["consumed"] == 0.0
    assert by_key["added_sugar_g"]["measured_coverage_pct"] == 50.0

    # Log high-dose Iron + Folic Acid Tablet (60 mg iron > 45 mg UL) + magnesium supplement (400 mg > 350 mg UL)
    ifa = next(
        i
        for i in client.get("/api/v1/nutrition/foods/search?q=Iron%20Folic%20Acid").json()["items"]
        if i["canonical_name"] == "Iron + Folic Acid Tablet"
    )
    assert client.post(
        "/api/v1/nutrition/meals",
        headers=h,
        json={
            "meal_type": "snack",
            "input_method": "text",
            "items": [{"food_id": ifa["id"], "display_name": ifa["canonical_name"], "quantity_g": 1}],
        },
    ).status_code == 201

    with SessionLocal() as db:
        db.add(
            SupplementAndFastingLog(
                user_id=uid,
                entry_kind="supplement",
                name="Magnesium Glycinate",
                dose_value=400.0,
                dose_unit="mg",
                nutrients_json={"magnesium_mg": 400.0},
            )
        )
        db.commit()

    warn_summary = client.get("/api/v1/nutrition/daily-summary", headers=h).json()
    assert warn_summary["has_tul_warnings"] is True
    assert len(warn_summary["tul_warnings"]) >= 2
    warn_by_key = {row["key"]: row for row in warn_summary["micronutrients_detail"]}
    assert warn_by_key["iron_mg"]["status"] == "above_ul"
    assert warn_by_key["iron_mg"]["tul_warning"] is not None
    assert warn_by_key["magnesium_mg"]["status"] == "above_ul"
    assert warn_by_key["magnesium_mg"]["tul_warning"] is not None


def test_health_targets_custom_vs_reset_and_conservative_lock(client):
    _, h = _register(client, "targets_b1@vital.in", sex="female")
    assert client.post("/api/v1/goals", headers=h, json={"primary_objective": "weight_loss"}).status_code == 201
    meas = client.post(
        "/api/v1/health/measurements",
        headers=h,
        json={"weight_kg": 72.0, "height_cm": 165.0, "activity_level": "moderately_active"},
    )
    assert meas.status_code == 201
    tdee_kcal = meas.json()["metrics"]["tdee_kcal"]

    plan_rec = client.get("/api/v1/health/aura-plan", headers=h).json()
    rec_kcal = plan_rec["active_target"]["calorie_target_kcal"]
    rec_protein = plan_rec["active_target"]["protein_g"]
    assert plan_rec["is_custom_override"] is False
    assert plan_rec["target_mode"] == "recommended"
    assert plan_rec["active_target"]["is_custom_override"] is False
    assert plan_rec["active_target"]["target_mode"] == "recommended"

    # Custom override switches target_mode -> "custom"
    custom = client.put(
        "/api/v1/health/targets/custom",
        headers=h,
        json={"calorie_target_kcal": 1850, "protein_g": 135},
    )
    assert custom.status_code == 200
    cbody = custom.json()
    assert cbody["is_custom_override"] is True
    assert cbody["target_mode"] == "custom"
    assert cbody["calorie_target_kcal"] == 1850

    plan_custom = client.get("/api/v1/health/aura-plan", headers=h).json()
    assert plan_custom["is_custom_override"] is True
    assert plan_custom["target_mode"] == "custom"
    assert plan_custom["active_target"]["is_custom_override"] is True
    assert plan_custom["active_target"]["target_mode"] == "custom"
    assert plan_custom["active_target"]["calorie_target_kcal"] == 1850

    # Reset restores recommended engine targets
    reset = client.post("/api/v1/health/targets/reset", headers=h)
    assert reset.status_code == 200
    rbody = reset.json()
    assert rbody["is_custom_override"] is False
    assert rbody["target_mode"] == "recommended"
    assert rbody["adjustment_reason"] == "reset_to_recommended"
    assert rbody["formula_version"] == "vital-health-v2.0.0"
    assert rbody["calorie_target_kcal"] == rec_kcal
    assert rbody["protein_g"] == rec_protein

    plan_after_reset = client.get("/api/v1/health/aura-plan", headers=h).json()
    assert plan_after_reset["is_custom_override"] is False
    assert plan_after_reset["target_mode"] == "recommended"
    assert plan_after_reset["engine_version"] == "vital-health-v2.0.0"
    assert plan_after_reset["calorie_range"]["min"] < rec_kcal < plan_after_reset["calorie_range"]["max"]

    # Conservative Mode lock blocks deficits and caps renal protein
    assert client.post(
        "/api/v1/health/screening",
        headers=h,
        json={"pregnancy_or_breastfeeding": True, "conditions": ["kidney_disease"]},
    ).status_code == 200
    locked_custom = client.put(
        "/api/v1/health/targets/custom",
        headers=h,
        json={"calorie_target_kcal": 1300, "protein_g": 180},
    )
    assert locked_custom.status_code == 200
    lbody = locked_custom.json()
    assert lbody["conservative_mode"] is True
    assert lbody["calorie_target_kcal"] >= round(tdee_kcal)
    assert lbody["protein_g"] <= round(72.0 * 0.9) + 1
    assert any("conservative mode" in w.lower() for w in lbody["safety_adjustments"])

    locked_reset = client.post("/api/v1/health/targets/reset", headers=h).json()
    assert locked_reset["is_custom_override"] is False
    assert locked_reset["target_mode"] == "recommended"
    assert locked_reset["conservative_mode"] is True
    assert locked_reset["calorie_target_kcal"] >= round(tdee_kcal)

    # Reset without prior measurements cleanly clears custom override back to qualitative baseline
    _, h_nomeas = _register(client, "nomeas_b1@vital.in", sex="female")
    assert client.put("/api/v1/health/targets/custom", headers=h_nomeas, json={"calorie_target_kcal": 1750}).json()["target_mode"] == "custom"
    qual_reset = client.post("/api/v1/health/targets/reset", headers=h_nomeas)
    assert qual_reset.status_code == 200
    assert qual_reset.json()["target_mode"] == "recommended"
    assert qual_reset.json()["is_custom_override"] is False
    assert qual_reset.json()["adjustment_reason"] == "reset_to_recommended"


def test_dpdp_export_and_erasure_covers_phase3_tables(client, test_db_session):
    _, SessionLocal = test_db_session
    uid, h = _register(client, "dpdp_p3@vital.in")

    assert client.put(
        "/api/v1/nutrition/utensils",
        headers=h,
        json={"presets": [{"utensil_key": "small_katori", "label": "Brass Katori", "volume_ml": 140.0}]},
    ).status_code == 200
    dal = next(
        i
        for i in client.get("/api/v1/nutrition/foods/search?q=Dal%20Tadka").json()["items"]
        if i["canonical_name"] == "Dal Tadka"
    )

    with SessionLocal() as db:
        curated_src = db.query(FoodSource).filter(FoodSource.code == "VITAL_CURATED_IN").one()
        custom_food = Food(
            source_id=curated_src.id,
            canonical_name="My Grandma Khichdi",
            category="grains",
            is_indian_dish=True,
            default_serving_g=180.0,
            density_g_per_ml=0.84,
            moderation_status="pending",
            created_by_user_id=uid,
            verified=False,
        )
        db.add(custom_food)
        db.flush()
        custom_food_id = custom_food.id
        db.add(
            FoodNutrient(
                food_id=custom_food_id,
                calories_per_100g=135.0,
                protein_g_per_100g=5.0,
                carbs_g_per_100g=20.0,
                fat_g_per_100g=3.5,
                fibre_g_per_100g=2.0,
            )
        )
        db.add(
            FoodErrorReport(
                food_id=dal["id"],
                reporter_user_id=uid,
                issue_type="nutrition_value",
                description="Sodium slightly high for home dal.",
                suggested_correction={"sodium_mg": 220},
            )
        )
        plan = MealPlan(
            user_id=uid,
            week_start_date=date(2026, 12, 21),
            dietary_pattern="vegetarian",
            budget_inr_per_day=200,
            max_prep_minutes=25,
        )
        db.add(plan)
        db.flush()
        db.add(
            MealPlanItem(
                meal_plan_id=plan.id,
                day_index=0,
                slot="lunch",
                title="Dal Tadka + Rice",
                food_id=dal["id"],
                calories=420.0,
                protein_g=14.0,
            )
        )
        db.add(
            NutritionChallengeLog(
                user_id=uid,
                challenge_code="clean_plate_30",
                log_date=date(2026, 12, 24),
                completed=True,
                note="Balanced thali",
            )
        )
        db.add(
            SupplementAndFastingLog(
                user_id=uid,
                entry_kind="supplement",
                name="Vitamin D3",
                dose_value=2000.0,
                dose_unit="IU",
                nutrients_json={"vitamin_d_mcg": 50.0},
            )
        )
        db.commit()

    exp = client.post("/api/v1/privacy/export", headers=h)
    assert exp.status_code == 200
    bundle = exp.json()["data"]
    assert len(bundle["utensil_presets"]) == 1 and bundle["utensil_presets"][0]["volume_ml"] == 140.0
    assert len(bundle["food_error_reports"]) == 1
    assert len(bundle["meal_plans"]) == 1 and len(bundle["meal_plans"][0]["items"]) == 1
    assert len(bundle["nutrition_challenge_logs"]) == 1
    assert len(bundle["supplement_and_fasting_logs"]) == 1
    assert len(bundle["custom_foods"]) == 1 and bundle["custom_foods"][0]["canonical_name"] == "My Grandma Khichdi"

    erase = client.delete("/api/v1/privacy/account", headers=h)
    assert erase.status_code == 200 and erase.json()["status"] == "completed"

    with SessionLocal() as db:
        assert db.query(UserUtensilPreset).filter(UserUtensilPreset.user_id == uid).count() == 0
        assert db.query(FoodErrorReport).filter(FoodErrorReport.reporter_user_id == uid).count() == 0
        assert db.query(MealPlan).filter(MealPlan.user_id == uid).count() == 0
        assert db.query(MealPlanItem).count() == 0
        assert db.query(NutritionChallengeLog).filter(NutritionChallengeLog.user_id == uid).count() == 0
        assert db.query(SupplementAndFastingLog).filter(SupplementAndFastingLog.user_id == uid).count() == 0
        assert db.query(Food).filter(Food.created_by_user_id == uid).count() == 0
        assert db.get(Food, custom_food_id) is None
        assert db.query(Recipe).filter(Recipe.user_id == uid).count() == 0
