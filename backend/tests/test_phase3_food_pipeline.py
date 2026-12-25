"""Stage B2 Part 2 tests: next-meal, 7-day meal plan + swap + shopping list, clean-plate, supplement/fasting/alcohol, benchmark."""

import json
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from app.modules.nutrition.models import Food, FoodNutrient, FoodSource
from app.modules.nutrition.service import seed_food_catalog


def _reg(client, email: str, name: str = "B2P2 User") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": name,
            "date_of_birth": "1995-08-20",
            "country": "IN",
            "timezone": "Asia/Kolkata",
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["user_id"], {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_next_meal_filters_allergens_ifct_diet_and_no_numbers(client, test_db_session):
    db, _ = test_db_session
    _, h = _reg(client, "nextmeal_p2@vital.in")
    seed_food_catalog(db)

    ifct_src = db.query(FoodSource).filter(FoodSource.code == "IFCT_2017").one()
    ifct_food = Food(
        source_id=ifct_src.id,
        canonical_name="IFCT High Protein Lentil Bowl",
        category="legumes",
        is_indian_dish=True,
        default_serving_g=200.0,
        density_g_per_ml=0.82,
        dietary_tags=["vegetarian", "vegan", "jain_safe"],
        nutrient_basis="cooked",
        is_active=True,
        verified=True,
        moderation_status="approved",
    )
    db.add(ifct_food)
    db.flush()
    db.add(
        FoodNutrient(
            food_id=ifct_food.id,
            calories_per_100g=140.0,
            protein_g_per_100g=42.0,
            carbs_g_per_100g=12.0,
            fat_g_per_100g=2.0,
            fibre_g_per_100g=5.0,
        )
    )
    db.commit()

    assert (
        client.put(
            "/api/v1/users/me/preferences",
            headers=h,
            json={"dietary_pattern": "vegetarian", "dietary_restrictions": ["dairy", "peanuts"]},
        ).status_code
        == 200
    )
    res = client.get("/api/v1/nutrition/next-meal?slot=lunch", headers=h)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["headline"] == "Best-fit options for today"
    assert body["no_numbers_mode"] is False
    assert body["remaining"] is not None
    assert len(body["options"]) == 3
    for opt in body["options"]:
        assert opt["food_id"] != ifct_food.id
        assert "IFCT" not in opt["title"]
        assert "Paneer" not in opt["title"] and "Curd" not in opt["title"]
        assert "non_veg" not in opt["dietary_tags"]
        assert opt["why_this_fits"]

    assert (
        client.put(
            "/api/v1/users/me/preferences",
            headers=h,
            json={"dietary_pattern": "jain", "dietary_restrictions": []},
        ).status_code
        == 200
    )
    jain_body = client.get("/api/v1/nutrition/next-meal?slot=dinner", headers=h).json()
    assert len(jain_body["options"]) == 3
    assert all({"jain_safe", "jain"} & set(o["dietary_tags"]) for o in jain_body["options"])

    assert client.put("/api/v1/users/me/settings", headers=h, json={"no_numbers_mode": True}).status_code == 200
    nn_body = client.get("/api/v1/nutrition/next-meal?slot=breakfast", headers=h).json()
    assert nn_body["no_numbers_mode"] is True
    assert nn_body["remaining"] is None
    assert len(nn_body["options"]) == 3
    for opt in nn_body["options"]:
        assert not any(ch.isdigit() for ch in opt["why_this_fits"]), opt["why_this_fits"]


def test_meal_plan_generate_swap_and_categorized_shopping_list(client, test_db_session):
    db, _ = test_db_session
    _, h = _reg(client, "plan_p2@vital.in")
    _, h_other = _reg(client, "plan_other@vital.in")
    assert (
        client.put(
            "/api/v1/users/me/preferences",
            headers=h,
            json={"dietary_pattern": "vegetarian", "dietary_restrictions": ["peanuts"]},
        ).status_code
        == 200
    )

    plan_res = client.get("/api/v1/nutrition/meal-plan", headers=h)
    assert plan_res.status_code == 200, plan_res.text
    plan = plan_res.json()
    assert len(plan["items"]) == 21
    assert {it["slot"] for it in plan["items"]} == {"breakfast", "lunch", "dinner"}
    assert {it["day_index"] for it in plan["items"]} == set(range(7))
    assert set(plan["shopping_list"]) == {
        "Grains & Dals",
        "Dairy & Protein",
        "Produce",
        "Pantry & Fats",
    }
    all_shop_items = [row for rows in plan["shopping_list"].values() for row in rows]
    assert len(all_shop_items) > 0
    for row in all_shop_items:
        assert row["item_name"] and row["total_servings"] > 0 and row["estimated_cost_inr"] > 0 and row["days"]

    regen = client.post(
        "/api/v1/nutrition/meal-plan",
        headers=h,
        json={"dietary_pattern": "jain", "budget_inr_per_day": 220, "max_prep_minutes": 20},
    )
    assert regen.status_code == 200, regen.text
    rbody = regen.json()
    assert len(rbody["items"]) == 21 and rbody["dietary_pattern"] == "jain"
    assert client.get("/api/v1/nutrition/meal-plan", headers=h).json()["id"] == rbody["id"]

    target_item = next(it for it in rbody["items"] if it["slot"] == "snack" or it["slot"] == "breakfast")
    guavas = client.get("/api/v1/nutrition/foods/search?q=Guava").json()["items"]
    guava = next(f for f in guavas if f["canonical_name"] == "Guava (Amrood)")

    assert (
        client.put(
            "/api/v1/nutrition/meal-plan/swap",
            headers=h_other,
            json={"item_id": target_item["id"], "replacement_food_id": guava["id"]},
        ).status_code
        == 404
    )
    ifct_src = db.query(FoodSource).filter(FoodSource.code == "IFCT_2017").one()
    blocked_food = Food(
        source_id=ifct_src.id,
        canonical_name="IFCT Restricted Dish",
        category="grains",
        dietary_tags=["vegetarian", "jain_safe"],
        moderation_status="approved",
    )
    db.add(blocked_food)
    db.flush()
    db.add(FoodNutrient(food_id=blocked_food.id, calories_per_100g=100, protein_g_per_100g=3, carbs_g_per_100g=20, fat_g_per_100g=1))
    db.commit()
    assert (
        client.put(
            "/api/v1/nutrition/meal-plan/swap",
            headers=h,
            json={"item_id": target_item["id"], "replacement_food_id": blocked_food.id},
        ).status_code
        == 404
    )

    swapped = client.put(
        "/api/v1/nutrition/meal-plan/swap",
        headers=h,
        json={"item_id": target_item["id"], "replacement_food_id": guava["id"]},
    )
    assert swapped.status_code == 200, swapped.text
    sbody = swapped.json()
    swapped_row = next(it for it in sbody["items"] if it["id"] == target_item["id"])
    assert swapped_row["swapped_from"] == target_item["title"]
    assert swapped_row["title"] == "Guava (Amrood)"
    assert any(it["item_name"] == "Guava (Amrood)" for it in sbody["shopping_list"]["Produce"])


def test_clean_plate_30_forgiving_no_reset(client):
    _, h = _reg(client, "cleanplate_p2@vital.in")
    init_res = client.get("/api/v1/nutrition/clean-plate", headers=h)
    assert init_res.status_code == 200
    assert init_res.json()["completed_days"] == 0 and init_res.json()["target_days"] == 30

    today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    assert client.post("/api/v1/nutrition/clean-plate", headers=h, json={"log_date": str(today - timedelta(days=5)), "note": "Home dal"}).status_code == 201
    assert client.post("/api/v1/nutrition/clean-plate", headers=h, json={"log_date": str(today - timedelta(days=4)), "note": "Millet lunch"}).status_code == 201
    res_today = client.post("/api/v1/nutrition/clean-plate", headers=h, json={"note": "Balanced dinner"})
    assert res_today.status_code == 201
    body = res_today.json()
    assert body["completed_days"] == 3 and body["target_days"] == 30 and body["logged_today"] is True
    assert "never reset" in body["grace_message"].lower()
    assert len(body["recent_logs"]) == 3

    # Re-logging today stays idempotent at 3 completed days
    dup = client.post("/api/v1/nutrition/clean-plate", headers=h, json={"note": "Updated note"})
    assert dup.status_code == 201 and dup.json()["completed_days"] == 3


def test_supplement_fasting_alcohol_and_daily_summary_tul(client):
    _, h = _reg(client, "supp_p2@vital.in")

    iron_post = client.post(
        "/api/v1/nutrition/supplement-fasting",
        headers=h,
        json={"entry_kind": "supplement", "name": "Ferrous Ascorbate", "dose_value": 60.0, "dose_unit": "mg", "nutrients_json": {"iron_mg": 60.0}},
    )
    assert iron_post.status_code == 201, iron_post.text
    assert iron_post.json()["tul_warning"] and "45" in iron_post.json()["tul_warning"]

    summary = client.get("/api/v1/nutrition/daily-summary", headers=h).json()
    assert summary["has_tul_warnings"] is True
    assert any("iron" in w.lower() for w in summary["tul_warnings"])

    fast_post = client.post(
        "/api/v1/nutrition/supplement-fasting",
        headers=h,
        json={"entry_kind": "fasting", "name": "Navratri", "fasting_mode": "Navratri"},
    )
    assert fast_post.status_code == 201 and fast_post.json()["is_fasting_day"] is True
    assert client.get("/api/v1/nutrition/daily-summary", headers=h).json()["fasting_today"] is True
    fast_next = client.get("/api/v1/nutrition/next-meal", headers=h).json()
    assert all("fasting_navratri" in o["dietary_tags"] for o in fast_next["options"])

    alc_post = client.post(
        "/api/v1/nutrition/supplement-fasting",
        headers=h,
        json={"entry_kind": "alcohol", "name": "Craft Lager", "volume_ml": 330.0, "abv_pct": 5.0},
    )
    assert alc_post.status_code == 201, alc_post.text
    ab = alc_post.json()
    assert ab["ethanol_g"] == pytest.approx(13.02, abs=0.05)
    assert ab["ethanol_kcal"] == pytest.approx(ab["ethanol_g"] * 7.0, abs=0.2)
    assert ab["standard_drinks"] == pytest.approx(1.3, abs=0.05)
    assert "water" in ab["hydration_note"].lower()
    assert not any(w in ab["hydration_note"].lower() for w in ("shame", "guilt", "bad", "cheat"))

    listed = client.get("/api/v1/nutrition/supplement-fasting", headers=h).json()
    assert len(listed["items"]) == 3 and listed["fasting_today"] is True and listed["has_tul_warnings"] is True


def test_benchmark_manifest_has_20_cases_and_script_passes():
    repo_root = Path(__file__).resolve().parents[2]
    manifest = json.loads(
        (repo_root / "backend" / "tests" / "fixtures" / "food_benchmark_manifest.json").read_text(encoding="utf-8")
    )
    assert len(manifest["cases"]) == 20
    if str(repo_root) not in sys.path:
        sys.path.insert(0, str(repo_root))
    from scripts.ci.benchmark_food_pipeline import main as bench_main

    assert bench_main() == 0
