"""Phase 0 Track 2 defect regression tests (D2 portion/yield math and D3 IANA timezone/DST)."""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.modules.nutrition.calculator import compute_ingredient_nutrition
from app.modules.nutrition.models import Food, Meal, UserFoodCorrection
from app.modules.nutrition.service import search_foods, seed_food_catalog


def _register_user(client, *, email: str, timezone_name: str = "Asia/Kolkata") -> tuple[str, dict[str, str]]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": "Test User",
            "date_of_birth": "1995-05-10",
            "country": "IN",
            "timezone": timezone_name,
            "dpdp_health_consent": True,
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return body["user_id"], {"Authorization": f"Bearer {body['access_token']}"}


def test_d2_portion_range_invariant_across_all_foods_and_rolled_oats_raw_yield(client, test_db_session):
    db, _ = test_db_session
    user_id, headers = _register_user(client, email="d2@vital.in")
    seed_food_catalog(db)
    all_foods = db.query(Food).all()
    assert len(all_foods) >= 15

    papad = next(f for f in all_foods if f.canonical_name == "Papad (Roasted)")
    rice = next(f for f in all_foods if f.canonical_name == "Cooked White Rice")
    db.add_all([
        UserFoodCorrection(user_id=user_id, detected_label=papad.canonical_name.lower(), corrected_food_id=papad.id, preferred_portion_g=12.0),
        UserFoodCorrection(user_id=user_id, detected_label=rice.canonical_name.lower(), corrected_food_id=rice.id, preferred_portion_g=450.0),
    ])
    db.commit()

    for richness in ("home_light", "standard", "restaurant_rich"):
        for bowl_mode in ("basic", "intermediate", "advanced"):
            rec = client.post(
                "/api/v1/nutrition/food-recognition",
                headers=headers,
                json={"detected_hints": [f.canonical_name for f in all_foods], "cooking_richness": richness, "bowl_mode": bowl_mode},
            )
            assert rec.status_code == 200
            items = rec.json()["items"]
            assert len(items) == len(all_foods)
            for item in items:
                assert item["confidence_low_g"] <= item["estimated_quantity_g"] <= item["confidence_high_g"]

    oats_items = search_foods(db, "Rolled Oats", limit=1)
    assert oats_items[0]["nutrient_basis"] == "raw"
    oats_calc = compute_ingredient_nutrition(
        weight_g=50.0, calories_per_100g=379.0, protein_g_per_100g=13.2,
        carbs_g_per_100g=67.7, fat_g_per_100g=6.5, fibre_g_per_100g=10.1,
        is_raw_weight=True, raw_to_cooked_ratio=2.8, nutrient_basis="raw",
    )
    assert oats_calc["effective_weight_g"] == 50.0 and oats_calc["cooked_yield_g"] == 140.0
    assert oats_calc["calories"] == pytest.approx(189.5, abs=0.1)

    oats_recipe = client.post(
        "/api/v1/nutrition/recipes",
        headers=headers,
        json={"name": "Morning Oatmeal", "servings": 1, "ingredients": [{"food_id": oats_items[0]["id"], "weight_g": 50.0, "is_raw_weight": True, "cooking_method": "boiled"}]},
    )
    assert oats_recipe.status_code == 201
    assert oats_recipe.json()["nutrition_summary"]["total"]["calories"] == pytest.approx(189.5, abs=0.5)

    missing_calc = client.post("/api/v1/nutrition/recipes/nonexistent-recipe/calculate", headers=headers)
    assert missing_calc.status_code == 404
    assert missing_calc.headers["content-type"].startswith("application/problem+json")


def test_d3_iana_timezone_and_dst_history_bucketing(client, test_db_session):
    _, SessionLocal = test_db_session
    bad_reg = client.post(
        "/api/v1/auth/register",
        json={"email": "badtz@vital.in", "password": "StrongPassword123!", "display_name": "BadTZ", "date_of_birth": "1995-05-10", "timezone": "Mars/Olympus_Mons", "dpdp_health_consent": True},
    )
    assert bad_reg.status_code == 422 and bad_reg.headers["content-type"].startswith("application/problem+json")

    ist_id, ist_h = _register_user(client, email="ist@vital.in", timezone_name="Asia/Kolkata")
    assert client.put("/api/v1/users/me", headers=ist_h, json={"timezone": "Invalid/Zone"}).status_code == 422

    now_utc = datetime.now(UTC)
    ist_tz = ZoneInfo("Asia/Kolkata")
    ist_today = now_utc.astimezone(ist_tz).date()
    ist_prev = ist_today - timedelta(days=1)
    before_midnight_utc = datetime.combine(ist_prev, datetime.max.time().replace(hour=23, minute=59), tzinfo=ist_tz).astimezone(UTC)
    after_midnight_utc = datetime.combine(ist_today, datetime.min.time().replace(hour=0, minute=5), tzinfo=ist_tz).astimezone(UTC)

    with SessionLocal() as db:
        db.add(Meal(user_id=ist_id, meal_type="dinner", input_method="text", total_calories=400, logged_at=before_midnight_utc))
        db.add(Meal(user_id=ist_id, meal_type="breakfast", input_method="text", total_calories=300, logged_at=after_midnight_utc))
        db.commit()

    ist_hist = client.get("/api/v1/nutrition/history?days=7", headers=ist_h)
    assert ist_hist.status_code == 200
    by_date = {row["date"]: row for row in ist_hist.json()["history"]}
    assert by_date[ist_prev.isoformat()]["calories"] == 400.0
    assert by_date[ist_today.isoformat()]["calories"] == 300.0
    assert by_date[ist_today.isoformat()]["latest_logged_at"].endswith("Z")

    ny_id, ny_h = _register_user(client, email="ny@vital.in", timezone_name="America/New_York")
    ny_tz = ZoneInfo("America/New_York")
    ny_today = datetime.now(ny_tz).date()
    ny_yesterday = ny_today - timedelta(days=1)
    late_ny_utc = datetime.combine(ny_yesterday, datetime.max.time().replace(hour=23, minute=30), tzinfo=ny_tz).astimezone(UTC)
    with SessionLocal() as db:
        db.add(Meal(user_id=ny_id, meal_type="dinner", input_method="text", total_calories=520, logged_at=late_ny_utc))
        db.commit()

    ny_hist = client.get("/api/v1/nutrition/history?days=7", headers=ny_h)
    assert ny_hist.status_code == 200
    assert {row["date"]: row["calories"] for row in ny_hist.json()["history"]}[ny_yesterday.isoformat()] == 520.0

    ch = client.post("/api/v1/gamification/challenges", headers=ny_h, json={"title": "NY Consistency"})
    assert ch.status_code == 201 and ch.json()["start_date"] == ny_today.isoformat()
