"""Tests for Nutrition Intelligence, Recipes, Bowl Estimation, Fitness Engine, and Daily Planner."""

def _auth_headers(client, email="rohan@example.com"):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "display_name": "Rohan",
            "date_of_birth": "1996-03-20",
            "country": "IN",
            "dpdp_health_consent": True,
        },
    )
    return {"Authorization": f"Bearer {reg.json()['access_token']}"}


def test_food_search_bowl_modes_and_editable_recipes(client):
    headers = _auth_headers(client)

    # Search by Indian alias ("dahi")
    search = client.get("/api/v1/nutrition/foods/search?q=dahi")
    assert search.status_code == 200
    items = search.json()["items"]
    assert any(i["canonical_name"] == "Curd (Dahi)" for i in items)

    rice_res = client.get("/api/v1/nutrition/foods/search?q=rice").json()["items"]
    rice = next(i for i in rice_res if i["canonical_name"] == "Cooked White Rice")
    chicken = client.get("/api/v1/nutrition/foods/search?q=chicken").json()["items"][0]

    # Bowl estimation across basic & intermediate modes
    bowl_basic = client.post(
        "/api/v1/nutrition/bowl-estimate",
        json={"food_id": rice["id"], "mode": "basic", "utensil_preset": "medium_bowl"},
    )
    assert bowl_basic.status_code == 200
    assert bowl_basic.json()["estimated_weight_g"] > 100

    bowl_inter = client.post(
        "/api/v1/nutrition/bowl-estimate",
        json={
            "food_id": rice["id"],
            "mode": "intermediate",
            "top_diameter_cm": 14.0,
            "bottom_diameter_cm": 9.0,
            "height_cm": 6.5,
        },
    )
    assert bowl_inter.status_code == 200
    assert bowl_inter.json()["confidence_low_g"] < bowl_inter.json()["confidence_high_g"]

    # Create editable recipe with raw-to-cooked yield conversion
    recipe = client.post(
        "/api/v1/nutrition/recipes",
        headers=headers,
        json={
            "name": "Chicken Fried Rice",
            "servings": 2,
            "ingredients": [
                {"food_id": rice["id"], "weight_g": 200, "is_raw_weight": False},
                {"food_id": chicken["id"], "weight_g": 150, "is_raw_weight": True, "cooking_method": "pan_cooked"},
            ],
        },
    )
    assert recipe.status_code == 201
    rid = recipe.json()["id"]
    kcal_before = recipe.json()["nutrition_summary"]["total"]["calories"]

    # Edit recipe ingredient quantity and confirm recalculation
    updated = client.put(
        f"/api/v1/nutrition/recipes/{rid}",
        headers=headers,
        json={
            "servings": 1,
            "cooking_richness": "restaurant_rich",
            "ingredients": [
                {"food_id": rice["id"], "weight_g": 300, "is_raw_weight": False},
                {"food_id": chicken["id"], "weight_g": 200, "is_raw_weight": True, "cooking_method": "pan_cooked"},
            ],
        },
    )
    assert updated.status_code == 200
    assert updated.json()["nutrition_summary"]["total"]["calories"] > kcal_before


def test_food_recognition_meal_log_and_recommendations(client):
    headers = _auth_headers(client, "meera@example.com")
    rec = client.post(
        "/api/v1/nutrition/food-recognition",
        headers=headers,
        json={"detected_hints": ["rice", "sambar", "dahi"], "cooking_richness": "standard"},
    )
    assert rec.status_code == 200
    cands = rec.json()["candidates"]
    assert len(cands) == 3

    meal = client.post(
        "/api/v1/nutrition/meals",
        headers=headers,
        json={
            "meal_type": "lunch",
            "input_method": "camera",
            "items": [
                {
                    "food_id": cands[0]["food_id"],
                    "display_name": cands[0]["canonical_name"],
                    "quantity_g": 240,
                    "detected_label": "rice",
                }
            ],
        },
    )
    assert meal.status_code == 201
    assert meal.json()["total_calories"] > 250

    # Subsequent recognition recalls user's portion correction (240g)
    rec2 = client.post(
        "/api/v1/nutrition/food-recognition",
        headers=headers,
        json={"detected_hints": ["rice"]},
    )
    assert rec2.json()["candidates"][0]["estimated_quantity_g"] == 240.0
    assert rec2.json()["candidates"][0]["personalized_from_history"] is True

    recs = client.get("/api/v1/nutrition/recommendations", headers=headers)
    assert recs.status_code == 200
    assert len(recs.json()["suggestions"]) >= 1


def test_calisthenics_workout_generation_prs_and_dynamic_reschedule(client):
    headers = _auth_headers(client, "vikram@example.com")
    client.post(
        "/api/v1/goals",
        headers=headers,
        json={
            "primary_objective": "calisthenics",
            "secondary_objectives": ["improve_flexibility"],
            "experience_level": "beginner",
        },
    )
    gen = client.post(
        "/api/v1/workouts/generate",
        headers=headers,
        json={
            "training_style": "calisthenics",
            "weekly_days": 4,
            "calisthenics_baseline": {"pushups": 5, "pullups": 0, "plank_seconds": 20},
        },
    )
    assert gen.status_code == 201
    sess_id = gen.json()["today_session_id"]

    # Complete session with a set and verify PR creation
    upd = client.put(
        f"/api/v1/workouts/sessions/{sess_id}",
        headers=headers,
        json={
            "status": "completed",
            "sets": [
                {"exercise_name": "Barbell Bench Press", "set_number": 1, "reps": 5, "weight_kg": 100.0}
            ],
        },
    )
    assert upd.status_code == 200
    assert len(upd.json()["new_personal_records"]) == 1

    # Daily schedule & dynamic rescheduling
    sched = client.get("/api/v1/planner/today", headers=headers)
    assert sched.status_code == 200
    workout_item = next(i for i in sched.json()["items"] if i["activity_type"] == "workout")

    resched = client.post(
        "/api/v1/planner/reschedule",
        headers=headers,
        json={"schedule_item_id": workout_item["id"], "action": "shorter_session"},
    )
    assert resched.status_code == 200
    assert "Express Home Session" in resched.json()["title"]

