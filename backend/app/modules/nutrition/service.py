"""Service layer for Food Catalog, Recipes, Bowl Estimation, Recognition, and Meal Logging."""

from datetime import timedelta
from fastapi import HTTPException
from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session

from app.core.database import user_local_day_bounds, utcnow
from app.core.outbox import emit_event
from app.modules.fitness.models import ActivitySession
from app.modules.health.engine import ADULT_MICRONUTRIENT_REFERENCE
from app.modules.health.models import HealthMeasurement, HealthTarget
from app.modules.identity.models import User, UserPreference, UserProfile
from app.modules.nutrition.calculator import compute_ingredient_nutrition, estimate_bowl_weight
from app.modules.nutrition.models import (
    CookingYieldFactor,
    Food,
    FoodAlias,
    FoodNutrient,
    FoodSource,
    Meal,
    MealItem,
    Recipe,
    RecipeIngredient,
    UserFoodCorrection,
)
from app.modules.nutrition.schemas import (
    BowlEstimateRequest,
    FoodRecognitionRequest,
    MealCreateRequest,
    RecipeCreateRequest,
    RecipeUpdateRequest,
)


def seed_food_catalog(db: Session) -> None:
    """Idempotently seed USDA CC0 + curated Indian food sources, foods, aliases, and yield factors."""
    if db.scalar(select(FoodSource.id).limit(1)):
        return

    usda = FoodSource(
        code="USDA_FDC",
        name="USDA FoodData Central",
        license_type="CC0_PUBLIC_DOMAIN",
        commercial_allowed=True,
        attribution="U.S. Department of Agriculture, Agricultural Research Service",
    )
    vital_curated = FoodSource(
        code="VITAL_CURATED_IN",
        name="VITAL Curated Indian Home & Regional Foods",
        license_type="PROPRIETARY_INTERNAL",
        commercial_allowed=True,
    )
    # Gated until written permission is obtained per Part 4.5
    ifct_gated = FoodSource(
        code="IFCT_2017",
        name="Indian Food Composition Tables (NIN/ICMR)",
        license_type="COMMERCIAL_PERMISSION_REQUIRED",
        commercial_allowed=False,
        attribution="ICMR-National Institute of Nutrition (disabled pending written license)",
    )
    db.add_all([usda, vital_curated, ifct_gated])
    db.flush()

    yields = [
        CookingYieldFactor(ingredient_category="grains", cooking_method="boiled", raw_to_cooked_ratio=2.8),
        CookingYieldFactor(ingredient_category="legumes", cooking_method="boiled", raw_to_cooked_ratio=2.4),
        CookingYieldFactor(ingredient_category="poultry", cooking_method="pan_cooked", raw_to_cooked_ratio=0.75),
        CookingYieldFactor(ingredient_category="vegetables", cooking_method="pan_cooked", raw_to_cooked_ratio=0.85),
    ]
    db.add_all(yields)

    catalog = [
        ("Cooked White Rice", "grains", True, 200.0, 0.85, ["vegetarian", "vegan", "gluten_free"], 130, 2.7, 28.0, 0.3, 0.4, {"iron_mg": 0.2, "potassium_mg": 35.0}, ["chawal", "bhat", "steamed rice"]),
        ("Sambar", "legumes", True, 150.0, 1.02, ["vegetarian", "vegan"], 68, 3.2, 9.5, 1.8, 2.4, {"calcium_mg": 28.0, "iron_mg": 1.1}, ["lentil sambar", "dal sambar"]),
        ("Potato Fry", "vegetables", True, 80.0, 0.72, ["vegetarian", "vegan"], 148, 2.1, 19.5, 6.8, 2.2, {"potassium_mg": 380.0, "vitamin_c_mg": 12.0}, ["aloo fry", "urulaikizhangu"]),
        ("Curd (Dahi)", "dairy", True, 100.0, 1.03, ["vegetarian"], 61, 3.5, 4.7, 3.3, 0.0, {"calcium_mg": 121.0, "vitamin_b12_mcg": 0.4}, ["dahi", "plain yogurt", "thayir"]),
        ("Papad (Roasted)", "snacks", True, 15.0, 0.35, ["vegetarian", "vegan"], 310, 21.0, 52.0, 2.5, 6.0, {"sodium_mg": 1100.0}, ["appalam", "pappadum"]),
        ("Chicken Breast (Cooked)", "poultry", False, 100.0, 0.98, ["high_protein", "non_veg"], 165, 31.0, 0.0, 3.6, 0.0, {"vitamin_b6_mg": 0.6, "zinc_mg": 1.0}, ["grilled chicken", "chicken"]),
        ("Whole Egg (Boiled)", "eggs", False, 50.0, 1.01, ["vegetarian_eggitarian", "high_protein"], 144, 12.6, 0.8, 9.5, 0.0, {"vitamin_b12_mcg": 1.1, "vitamin_d_mcg": 2.0}, ["anda", "egg"]),
        ("Paneer", "dairy", True, 100.0, 1.02, ["vegetarian", "high_protein"], 265, 18.3, 1.2, 20.8, 0.0, {"calcium_mg": 208.0}, ["cottage cheese"]),
        ("Dal Tadka", "legumes", True, 180.0, 1.02, ["vegetarian", "vegan"], 118, 6.4, 15.2, 3.6, 3.8, {"iron_mg": 1.9, "magnesium_mg": 32.0}, ["toor dal", "yellow dal"]),
        ("Whole Wheat Roti", "grains", True, 40.0, 0.65, ["vegetarian", "vegan"], 264, 9.2, 51.0, 2.4, 7.2, {"iron_mg": 2.6, "magnesium_mg": 65.0}, ["chapati", "phulka"]),
        ("Rolled Oats", "grains", False, 50.0, 0.45, ["vegetarian", "vegan"], 379, 13.2, 67.7, 6.5, 10.1, {"magnesium_mg": 138.0, "iron_mg": 4.3}, ["oats", "oatmeal"]),
        ("Carrot", "vegetables", False, 30.0, 0.64, ["vegetarian", "vegan"], 41, 0.9, 9.6, 0.2, 2.8, {"vitamin_a_mcg": 835.0}, ["gajar"]),
        ("Cooking Oil", "fats", False, 10.0, 0.92, ["vegetarian", "vegan"], 884, 0.0, 0.0, 100.0, 0.0, {"vitamin_e_mg": 14.0}, ["oil", "vegetable oil"]),
        ("Soy Sauce", "condiments", False, 10.0, 1.15, ["vegetarian", "vegan"], 53, 8.1, 4.9, 0.6, 0.8, {"sodium_mg": 5493.0}, ["soya sauce"]),
        ("Banana", "fruits", False, 118.0, 0.94, ["vegetarian", "vegan"], 89, 1.1, 22.8, 0.3, 2.6, {"potassium_mg": 358.0, "vitamin_b6_mg": 0.4}, ["kela"]),
    ]

    for (
        name,
        cat,
        is_in,
        serv,
        dens,
        tags,
        kcal,
        prot,
        carbs,
        fat,
        fib,
        micros,
        aliases,
    ) in catalog:
        food = Food(
            source_id=vital_curated.id if is_in else usda.id,
            canonical_name=name,
            category=cat,
            is_indian_dish=is_in,
            default_serving_g=serv,
            density_g_per_ml=dens,
            dietary_tags=tags,
            is_active=True,
        )
        db.add(food)
        db.flush()
        db.add(
            FoodNutrient(
                food_id=food.id,
                calories_per_100g=kcal,
                protein_g_per_100g=prot,
                carbs_g_per_100g=carbs,
                fat_g_per_100g=fat,
                fibre_g_per_100g=fib,
                micronutrients_per_100g=micros,
            )
        )
        for alias in aliases:
            db.add(FoodAlias(food_id=food.id, alias_name=alias))

    db.commit()


def search_foods(db: Session, query: str, limit: int = 20) -> list[dict]:
    seed_food_catalog(db)
    q = f"%{query.strip().lower()}%"
    stmt = (
        select(Food)
        .join(FoodSource, Food.source_id == FoodSource.id)
        .outerjoin(FoodAlias, Food.id == FoodAlias.food_id)
        .where(
            Food.is_active.is_(True),
            FoodSource.commercial_allowed.is_(True),
            or_(Food.canonical_name.ilike(q), FoodAlias.alias_name.ilike(q)),
        )
        .distinct()
        .limit(limit)
    )
    foods = db.scalars(stmt).all()
    results = []
    for f in foods:
        n = f.nutrients
        results.append(
            {
                "id": f.id,
                "canonical_name": f.canonical_name,
                "category": f.category,
                "is_indian_dish": f.is_indian_dish,
                "default_serving_g": f.default_serving_g,
                "density_g_per_ml": f.density_g_per_ml,
                "calories_per_100g": n.calories_per_100g if n else 0,
                "protein_g_per_100g": n.protein_g_per_100g if n else 0,
                "carbs_g_per_100g": n.carbs_g_per_100g if n else 0,
                "fat_g_per_100g": n.fat_g_per_100g if n else 0,
                "fibre_g_per_100g": n.fibre_g_per_100g if n else 0,
            }
        )
    return results


def estimate_bowl_for_food(db: Session, req: BowlEstimateRequest) -> dict:
    seed_food_catalog(db)
    food = db.get(Food, req.food_id)
    if not food:
        raise HTTPException(status_code=404, detail="Food not found")
    est = estimate_bowl_weight(
        mode=req.mode,
        density_g_per_ml=food.density_g_per_ml,
        fill_ratio=req.fill_ratio,
        utensil_preset=req.utensil_preset,
        top_diameter_cm=req.top_diameter_cm,
        bottom_diameter_cm=req.bottom_diameter_cm,
        height_cm=req.height_cm,
        depth_volume_ml=req.depth_volume_ml,
    )
    return {
        "food_id": food.id,
        "food_name": food.canonical_name,
        "mode": est.mode,
        "capacity_ml": est.capacity_ml,
        "food_volume_ml": est.food_volume_ml,
        "estimated_weight_g": est.estimated_weight_g,
        "confidence_low_g": est.confidence_low_g,
        "confidence_high_g": est.confidence_high_g,
        "note": "Quantity is an estimate; confirm or edit before saving.",
    }


def _compute_recipe_totals(
    db: Session,
    ingredients: list[RecipeIngredient],
    servings: float,
    cooking_richness: str = "standard",
) -> dict:
    total = {"calories": 0.0, "protein_g": 0.0, "carbs_g": 0.0, "fat_g": 0.0, "fibre_g": 0.0}
    micros: dict[str, float] = {}
    breakdown = []

    for ing in ingredients:
        food = db.get(Food, ing.food_id)
        if not food or not food.nutrients:
            raise HTTPException(status_code=404, detail=f"Food {ing.food_id} not found")
        ratio = 1.0
        if ing.is_raw_weight:
            yf = db.scalar(
                select(CookingYieldFactor).where(
                    CookingYieldFactor.ingredient_category == food.category,
                    CookingYieldFactor.cooking_method == ing.cooking_method,
                )
            )
            if yf:
                ratio = yf.raw_to_cooked_ratio

        calc = compute_ingredient_nutrition(
            weight_g=ing.weight_g,
            calories_per_100g=food.nutrients.calories_per_100g,
            protein_g_per_100g=food.nutrients.protein_g_per_100g,
            carbs_g_per_100g=food.nutrients.carbs_g_per_100g,
            fat_g_per_100g=food.nutrients.fat_g_per_100g,
            fibre_g_per_100g=food.nutrients.fibre_g_per_100g,
            micronutrients_per_100g=food.nutrients.micronutrients_per_100g,
            is_raw_weight=ing.is_raw_weight,
            raw_to_cooked_ratio=ratio,
            cooking_richness=cooking_richness,
        )
        for k in total:
            total[k] += calc[k]
        for mk, mv in calc["micronutrients"].items():
            micros[mk] = round(micros.get(mk, 0.0) + mv, 3)

        breakdown.append(
            {
                "food_id": food.id,
                "name": food.canonical_name,
                "weight_g": ing.weight_g,
                "effective_weight_g": calc["effective_weight_g"],
                "calories": calc["calories"],
                "protein_g": calc["protein_g"],
                "carbs_g": calc["carbs_g"],
                "fat_g": calc["fat_g"],
            }
        )

    per_serving = {k: round(v / servings, 2) for k, v in total.items()}
    return {
        "total": {k: round(v, 2) for k, v in total.items()},
        "per_serving": per_serving,
        "servings": servings,
        "micronutrients_total": micros,
        "ingredients": breakdown,
    }


def create_recipe(db: Session, user: User, payload: RecipeCreateRequest) -> Recipe:
    seed_food_catalog(db)
    recipe = Recipe(
        user_id=user.id,
        name=payload.name,
        servings=payload.servings,
        cooking_method=payload.cooking_method,
    )
    db.add(recipe)
    db.flush()

    ing_rows = [
        RecipeIngredient(
            recipe_id=recipe.id,
            food_id=item.food_id,
            weight_g=item.weight_g,
            is_raw_weight=item.is_raw_weight,
            cooking_method=item.cooking_method,
        )
        for item in payload.ingredients
    ]
    db.add_all(ing_rows)
    db.flush()

    recipe.nutrition_summary = _compute_recipe_totals(
        db, ing_rows, payload.servings, payload.cooking_richness
    )
    db.commit()
    db.refresh(recipe)
    return recipe


def update_recipe(db: Session, user: User, recipe_id: str, payload: RecipeUpdateRequest) -> Recipe:
    recipe = db.get(Recipe, recipe_id)
    if not recipe or recipe.user_id != user.id:
        raise HTTPException(status_code=404, detail="Recipe not found")
    if payload.name is not None:
        recipe.name = payload.name
    if payload.servings is not None:
        recipe.servings = payload.servings
    if payload.cooking_method is not None:
        recipe.cooking_method = payload.cooking_method
    if payload.ingredients is not None:
        for old in list(recipe.ingredients):
            db.delete(old)
        db.flush()
        for item in payload.ingredients:
            db.add(
                RecipeIngredient(
                    recipe_id=recipe.id,
                    food_id=item.food_id,
                    weight_g=item.weight_g,
                    is_raw_weight=item.is_raw_weight,
                    cooking_method=item.cooking_method,
                )
            )
        db.flush()
    db.refresh(recipe)
    recipe.nutrition_summary = _compute_recipe_totals(
        db, recipe.ingredients, recipe.servings, payload.cooking_richness
    )
    db.commit()
    db.refresh(recipe)
    return recipe


def recognize_food_candidates(db: Session, user: User, req: FoodRecognitionRequest) -> dict:
    """
    Hybrid recognition pipeline: matches detected visual regions / hints against licensed food DB
    and applies prior user portion corrections.
    """
    seed_food_catalog(db)
    hints = req.detected_hints or ["Cooked White Rice", "Sambar", "Curd (Dahi)"]
    candidates = []

    for idx, hint in enumerate(hints):
        # Check user correction memory first
        corr = db.scalar(
            select(UserFoodCorrection).where(
                UserFoodCorrection.user_id == user.id,
                UserFoodCorrection.detected_label == hint.lower(),
            )
        )
        food = db.get(Food, corr.corrected_food_id) if corr else None
        if not food:
            matches = search_foods(db, hint, limit=1)
            food = db.get(Food, matches[0]["id"]) if matches else None

        if food and food.nutrients:
            bowl_est = estimate_bowl_weight(
                mode=req.bowl_mode,
                density_g_per_ml=food.density_g_per_ml,
                utensil_preset=req.utensil_preset,
            )
            qty = corr.preferred_portion_g if corr else food.default_serving_g
            nutr = compute_ingredient_nutrition(
                weight_g=qty,
                calories_per_100g=food.nutrients.calories_per_100g,
                protein_g_per_100g=food.nutrients.protein_g_per_100g,
                carbs_g_per_100g=food.nutrients.carbs_g_per_100g,
                fat_g_per_100g=food.nutrients.fat_g_per_100g,
                fibre_g_per_100g=food.nutrients.fibre_g_per_100g,
                cooking_richness=req.cooking_richness,
            )
            candidates.append(
                {
                    "region_id": idx + 1,
                    "detected_label": hint,
                    "food_id": food.id,
                    "canonical_name": food.canonical_name,
                    "estimated_quantity_g": qty,
                    "confidence_low_g": bowl_est.confidence_low_g,
                    "confidence_high_g": bowl_est.confidence_high_g,
                    "calories": nutr["calories"],
                    "protein_g": nutr["protein_g"],
                    "carbs_g": nutr["carbs_g"],
                    "fat_g": nutr["fat_g"],
                    "personalized_from_history": corr is not None,
                }
            )

    emit_event(
        db,
        event_type="MEAL_RECOGNISED",
        aggregate_type="food_recognition",
        aggregate_id=req.evidence_id or user.id,
        payload={"user_id": user.id, "candidate_count": len(candidates)},
    )
    db.commit()
    return {
        "evidence_id": req.evidence_id,
        "cooking_richness": req.cooking_richness,
        "candidates": candidates,
        "requires_user_confirmation": True,
    }


def log_meal(db: Session, user: User, payload: MealCreateRequest) -> Meal:
    seed_food_catalog(db)
    meal = Meal(
        user_id=user.id,
        meal_type=payload.meal_type,
        input_method=payload.input_method,
        evidence_id=payload.evidence_id,
        cooking_richness=payload.cooking_richness,
    )
    db.add(meal)
    db.flush()

    totals = {"calories": 0.0, "protein_g": 0.0, "carbs_g": 0.0, "fat_g": 0.0, "fibre_g": 0.0}
    micros: dict[str, float] = {}

    for item in payload.items:
        food = db.get(Food, item.food_id) if item.food_id else None
        if not food:
            matches = search_foods(db, item.display_name, limit=1)
            food = db.get(Food, matches[0]["id"]) if matches else None

        if food and food.nutrients:
            calc = compute_ingredient_nutrition(
                weight_g=item.quantity_g,
                calories_per_100g=food.nutrients.calories_per_100g,
                protein_g_per_100g=food.nutrients.protein_g_per_100g,
                carbs_g_per_100g=food.nutrients.carbs_g_per_100g,
                fat_g_per_100g=food.nutrients.fat_g_per_100g,
                fibre_g_per_100g=food.nutrients.fibre_g_per_100g,
                micronutrients_per_100g=food.nutrients.micronutrients_per_100g,
                cooking_richness=payload.cooking_richness,
            )
            # Save user correction preference when a detected_label was confirmed/edited
            if item.detected_label:
                existing_corr = db.scalar(
                    select(UserFoodCorrection).where(
                        UserFoodCorrection.user_id == user.id,
                        UserFoodCorrection.detected_label == item.detected_label.lower(),
                    )
                )
                if existing_corr:
                    existing_corr.corrected_food_id = food.id
                    existing_corr.preferred_portion_g = item.quantity_g
                    existing_corr.correction_count += 1
                else:
                    db.add(
                        UserFoodCorrection(
                            user_id=user.id,
                            detected_label=item.detected_label.lower(),
                            corrected_food_id=food.id,
                            preferred_portion_g=item.quantity_g,
                        )
                    )
        else:
            calc = {
                "calories": round(item.quantity_g * 1.5, 2),
                "protein_g": round(item.quantity_g * 0.05, 2),
                "carbs_g": round(item.quantity_g * 0.2, 2),
                "fat_g": round(item.quantity_g * 0.05, 2),
                "fibre_g": 1.0,
                "micronutrients": {},
            }

        db.add(
            MealItem(
                meal_id=meal.id,
                food_id=food.id if food else None,
                display_name=item.display_name,
                quantity_g=item.quantity_g,
                bowl_mode=item.bowl_mode,
                confidence_low_g=item.confidence_low_g,
                confidence_high_g=item.confidence_high_g,
                calories=calc["calories"],
                protein_g=calc["protein_g"],
                carbs_g=calc["carbs_g"],
                fat_g=calc["fat_g"],
                fibre_g=calc["fibre_g"],
            )
        )
        for k in totals:
            totals[k] += calc[k]
        for mk, mv in calc["micronutrients"].items():
            micros[mk] = round(micros.get(mk, 0.0) + mv, 3)

    meal.total_calories = round(totals["calories"], 2)
    meal.total_protein_g = round(totals["protein_g"], 2)
    meal.total_carbs_g = round(totals["carbs_g"], 2)
    meal.total_fat_g = round(totals["fat_g"], 2)
    meal.total_fibre_g = round(totals["fibre_g"], 2)
    meal.micronutrients = micros

    emit_event(
        db,
        event_type="MEAL_CONFIRMED",
        aggregate_type="meal",
        aggregate_id=meal.id,
        payload={
            "user_id": user.id,
            "meal_type": meal.meal_type,
            "calories": meal.total_calories,
            "protein_g": meal.total_protein_g,
        },
    )
    db.commit()
    db.refresh(meal)
    return meal


def get_daily_nutrition_summary(db: Session, user: User) -> dict:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    today, start_dt, end_dt = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    meals = db.scalars(
        select(Meal).where(
            Meal.user_id == user.id,
            Meal.logged_at >= start_dt,
            Meal.logged_at <= end_dt,
        )
    ).all()
    target = db.scalar(
        select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
    )

    consumed_kcal = round(sum(m.total_calories for m in meals), 1)
    consumed_p = round(sum(m.total_protein_g for m in meals), 1)
    consumed_c = round(sum(m.total_carbs_g for m in meals), 1)
    consumed_f = round(sum(m.total_fat_g for m in meals), 1)
    consumed_fib = round(sum(m.total_fibre_g for m in meals), 1)

    target_kcal = target.calorie_target_kcal if target else 2000
    target_p = target.protein_g if target else 120
    target_c = target.carbs_g if target else 220
    target_f = target.fat_g if target else 65
    target_fib = target.fibre_g if target else 30

    micro_targets = (
        target.micronutrient_targets
        if target and target.micronutrient_targets
        else ADULT_MICRONUTRIENT_REFERENCE
    )
    consumed_micros: dict[str, float] = {}
    meal_breakdown: dict[str, list[dict]] = {
        "breakfast": [],
        "lunch": [],
        "snack": [],
        "dinner": [],
        "other": [],
    }
    for m in meals:
        for mk, mv in (m.micronutrients or {}).items():
            consumed_micros[mk] = round(consumed_micros.get(mk, 0.0) + float(mv), 2)
        bucket = m.meal_type if m.meal_type in meal_breakdown else "other"
        meal_breakdown[bucket].append(
            {
                "id": m.id,
                "total_calories": m.total_calories,
                "total_protein_g": m.total_protein_g,
                "input_method": m.input_method,
                "logged_at": m.logged_at,
            }
        )

    micro_meta = {
        "vitamin_a_mcg": ("Vitamin A", "vitamins", "mcg"),
        "vitamin_b1_mg": ("Vitamin B1", "vitamins", "mg"),
        "vitamin_b2_mg": ("Vitamin B2", "vitamins", "mg"),
        "vitamin_b3_mg": ("Vitamin B3", "vitamins", "mg"),
        "vitamin_b6_mg": ("Vitamin B6", "vitamins", "mg"),
        "vitamin_b12_mcg": ("Vitamin B12", "vitamins", "mcg"),
        "vitamin_c_mg": ("Vitamin C", "vitamins", "mg"),
        "vitamin_d_mcg": ("Vitamin D", "vitamins", "mcg"),
        "vitamin_e_mg": ("Vitamin E", "vitamins", "mg"),
        "vitamin_k_mcg": ("Vitamin K", "vitamins", "mcg"),
        "calcium_mg": ("Calcium", "minerals", "mg"),
        "iron_mg": ("Iron", "minerals", "mg"),
        "magnesium_mg": ("Magnesium", "minerals", "mg"),
        "zinc_mg": ("Zinc", "minerals", "mg"),
        "potassium_mg": ("Potassium", "minerals", "mg"),
        "sodium_mg": ("Sodium", "minerals", "mg"),
    }
    micronutrients_detail = []
    for key, (label, cat, unit) in micro_meta.items():
        tgt = float(micro_targets.get(key, ADULT_MICRONUTRIENT_REFERENCE.get(key, 0.0)))
        cons = round(consumed_micros.get(key, 0.0), 2)
        micronutrients_detail.append(
            {
                "key": key,
                "label": label,
                "category": cat,
                "consumed": cons,
                "target": tgt,
                "remaining": max(0.0, round(tgt - cons, 2)),
                "unit": unit,
                "source": "ICMR-NIN / USDA reference",
                "confidence": "estimated_from_logged_meals",
            }
        )

    return {
        "date": str(today),
        "meal_count": len(meals),
        "consumed": {
            "calories": consumed_kcal,
            "protein_g": consumed_p,
            "carbs_g": consumed_c,
            "fat_g": consumed_f,
            "fibre_g": consumed_fib,
        },
        "targets": {
            "calories": target_kcal,
            "protein_g": target_p,
            "carbs_g": target_c,
            "fat_g": target_f,
            "fibre_g": target_fib,
        },
        "remaining": {
            "calories": max(0.0, round(target_kcal - consumed_kcal, 1)),
            "protein_g": max(0.0, round(target_p - consumed_p, 1)),
            "carbs_g": max(0.0, round(target_c - consumed_c, 1)),
            "fat_g": max(0.0, round(target_f - consumed_f, 1)),
        },
        "meal_breakdown": meal_breakdown,
        "micronutrients_detail": micronutrients_detail,
        "single_day_disclaimer": (
            "Single-day food logs show estimated intake vs reference guidelines and do not diagnose nutrient deficiencies."
        ),
        "meals": [
            {
                "id": m.id,
                "meal_type": m.meal_type,
                "total_calories": m.total_calories,
                "total_protein_g": m.total_protein_g,
                "input_method": m.input_method,
                "logged_at": m.logged_at,
            }
            for m in meals
        ],
    }


def recommend_meals(db: Session, user: User) -> dict:
    summary = get_daily_nutrition_summary(db, user)
    prefs = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    restrictions = [r.lower() for r in (prefs.dietary_restrictions if prefs else [])]
    rem_p = summary["remaining"]["protein_g"]
    rem_kcal = summary["remaining"]["calories"]

    options = [
        {
            "title": "Paneer Bhurji + 2 Whole Wheat Rotis + Curd",
            "protein_g": 34,
            "calories": 540,
            "tags": ["vegetarian", "indian"],
            "prep_minutes": 20,
        },
        {
            "title": "Grilled Chicken Breast + Dal Tadka + Steamed Rice",
            "protein_g": 44,
            "calories": 580,
            "tags": ["non_veg", "high_protein", "indian"],
            "prep_minutes": 25,
        },
        {
            "title": "Moong Dal Chilla (3) + Mint Chutney + Curd Bowl",
            "protein_g": 26,
            "calories": 420,
            "tags": ["vegetarian", "indian", "budget_friendly"],
            "prep_minutes": 15,
        },
        {
            "title": "Boiled Eggs (3) + Oats & Banana Bowl",
            "protein_g": 28,
            "calories": 460,
            "tags": ["eggitarian", "quick"],
            "prep_minutes": 10,
        },
    ]

    if "vegetarian" in restrictions or "vegan" in restrictions:
        options = [o for o in options if "non_veg" not in o["tags"]]
    if "vegan" in restrictions or "no_eggs" in restrictions:
        options = [o for o in options if "eggitarian" not in o["tags"]]

    # Rank by closeness to remaining protein & calorie budget
    ranked = sorted(
        options,
        key=lambda o: abs(o["protein_g"] - min(rem_p, 45)) + (0.05 * max(0.0, o["calories"] - rem_kcal)),
    )[:3]
    return {
        "remaining_protein_g": rem_p,
        "remaining_calories": rem_kcal,
        "suggestions": ranked,
        "guidance": "Suggestions align with your remaining targets and preferences—you choose what fits your day.",
    }


def get_nutrition_history(db: Session, user: User, days: int = 7) -> dict:
    cutoff = utcnow() - timedelta(days=days)
    meals = db.scalars(
        select(Meal)
        .where(Meal.user_id == user.id, Meal.logged_at >= cutoff)
        .order_by(Meal.logged_at.asc())
    ).all()
    by_day: dict[str, dict] = {}
    for m in meals:
        day_key = m.logged_at.date().isoformat()
        bucket = by_day.setdefault(
            day_key, {"date": day_key, "calories": 0.0, "protein_g": 0.0, "carbs_g": 0.0, "fat_g": 0.0, "meals": 0}
        )
        bucket["calories"] = round(bucket["calories"] + m.total_calories, 1)
        bucket["protein_g"] = round(bucket["protein_g"] + m.total_protein_g, 1)
        bucket["carbs_g"] = round(bucket["carbs_g"] + m.total_carbs_g, 1)
        bucket["fat_g"] = round(bucket["fat_g"] + m.total_fat_g, 1)
        bucket["meals"] += 1
    return {"days": days, "history": list(by_day.values())}


def list_user_recipes(db: Session, user: User) -> list[dict]:
    rows = db.scalars(
        select(Recipe).where(Recipe.user_id == user.id).order_by(desc(Recipe.updated_at))
    ).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "servings": r.servings,
            "cooking_method": r.cooking_method,
            "nutrition_summary": r.nutrition_summary,
        }
        for r in rows
    ]


def get_hydration_today(
    db: Session,
    user: User,
    *,
    hot_climate: bool = False,
    exercise_minutes: int = 0,
    clinician_limit_ml: int | None = None,
) -> dict:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
    today, start_dt, end_dt = user_local_day_bounds(profile.timezone if profile else "Asia/Kolkata")
    entries = db.scalars(
        select(ActivitySession)
        .where(
            ActivitySession.user_id == user.id,
            ActivitySession.activity_type == "hydration",
            ActivitySession.recorded_at >= start_dt,
            ActivitySession.recorded_at <= end_dt,
        )
        .order_by(ActivitySession.recorded_at.asc())
    ).all()

    target_row = db.scalar(
        select(HealthTarget).where(HealthTarget.user_id == user.id, HealthTarget.is_active.is_(True))
    )
    meas = db.scalar(
        select(HealthMeasurement)
        .where(HealthMeasurement.user_id == user.id)
        .order_by(desc(HealthMeasurement.recorded_at))
    )
    base_ml = target_row.hydration_ml if target_row else round((meas.weight_kg if meas else 68.0) * 35.0)
    extra_heat = 350 if hot_climate else 0
    extra_sweat = round((exercise_minutes / 30.0) * 250) if exercise_minutes > 0 else 0
    personalized_target_ml = max(1500, min(4800, base_ml + extra_heat + extra_sweat))
    if clinician_limit_ml is not None:
        personalized_target_ml = clinician_limit_ml

    logged_ml = sum(e.hydration_ml for e in entries)
    return {
        "date": str(today),
        "target_ml": personalized_target_ml,
        "logged_ml": logged_ml,
        "remaining_ml": max(0, personalized_target_ml - logged_ml),
        "basis": (
            "Clinician-specified limit applied."
            if clinician_limit_ml is not None
            else f"Personalized from body weight, activity, and {'warm climate + ' if hot_climate else ''}training duration."
        ),
        "measurement_disclaimer": (
            "Photo-logged hydration records container presence and user-confirmed volume; it does not prove swallowing."
        ),
        "timeline": [
            {
                "id": e.id,
                "amount_ml": e.hydration_ml,
                "evidence_id": e.evidence_id,
                "verification_label": "Photo Captured" if e.evidence_id else "Self Reported",
                "recorded_at": e.recorded_at,
            }
            for e in entries
        ],
    }


def log_hydration_entry(
    db: Session, user: User, *, amount_ml: int, evidence_id: str | None = None
) -> dict:
    entry = ActivitySession(
        user_id=user.id,
        activity_type="hydration",
        hydration_ml=amount_ml,
        evidence_id=evidence_id,
    )
    db.add(entry)
    db.flush()
    emit_event(
        db,
        event_type="ACTIVITY_CAPTURED",
        aggregate_type="activity_session",
        aggregate_id=entry.id,
        payload={"user_id": user.id, "activity_type": "hydration", "hydration_ml": amount_ml},
    )
    db.commit()
    return {
        "id": entry.id,
        "amount_ml": entry.hydration_ml,
        "verification_label": "Photo Captured" if evidence_id else "Self Reported",
        "recorded_at": entry.recorded_at,
    }

