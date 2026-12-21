"""Licensed food catalog seeding and search across USDA CC0 and VITAL curated Indian dishes."""

from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.modules.nutrition.models import (
    CookingYieldFactor,
    Food,
    FoodAlias,
    FoodNutrient,
    FoodSource,
)


def seed_food_catalog(db: Session) -> None:
    """Idempotently seed licensed food sources, foods (with raw/cooked nutrient basis), aliases, and yields."""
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

    # (name, category, is_in, serv_g, dens, tags, kcal, prot, carbs, fat, fib, micros, aliases, basis)
    catalog = [
        ("Cooked White Rice", "grains", True, 200.0, 0.85, ["vegetarian", "vegan", "gluten_free"], 130, 2.7, 28.0, 0.3, 0.4, {"iron_mg": 0.2, "potassium_mg": 35.0}, ["chawal", "bhat", "steamed rice", "rice"], "cooked"),
        ("Sambar", "legumes", True, 150.0, 1.02, ["vegetarian", "vegan"], 68, 3.2, 9.5, 1.8, 2.4, {"calcium_mg": 28.0, "iron_mg": 1.1}, ["lentil sambar", "dal sambar"], "cooked"),
        ("Potato Fry", "vegetables", True, 80.0, 0.72, ["vegetarian", "vegan"], 148, 2.1, 19.5, 6.8, 2.2, {"potassium_mg": 380.0, "vitamin_c_mg": 12.0}, ["aloo fry", "urulaikizhangu"], "cooked"),
        ("Curd (Dahi)", "dairy", True, 100.0, 1.03, ["vegetarian"], 61, 3.5, 4.7, 3.3, 0.0, {"calcium_mg": 121.0, "vitamin_b12_mcg": 0.4}, ["dahi", "plain yogurt", "thayir"], "cooked"),
        ("Papad (Roasted)", "snacks", True, 15.0, 0.35, ["vegetarian", "vegan"], 310, 21.0, 52.0, 2.5, 6.0, {"sodium_mg": 1100.0}, ["appalam", "pappadum"], "cooked"),
        ("Chicken Breast (Cooked)", "poultry", False, 100.0, 0.98, ["high_protein", "non_veg"], 165, 31.0, 0.0, 3.6, 0.0, {"vitamin_b6_mg": 0.6, "zinc_mg": 1.0}, ["grilled chicken", "chicken"], "cooked"),
        ("Whole Egg (Boiled)", "eggs", False, 50.0, 1.01, ["vegetarian_eggitarian", "high_protein"], 144, 12.6, 0.8, 9.5, 0.0, {"vitamin_b12_mcg": 1.1, "vitamin_d_mcg": 2.0}, ["anda", "egg"], "cooked"),
        ("Paneer", "dairy", True, 100.0, 1.02, ["vegetarian", "high_protein"], 265, 18.3, 1.2, 20.8, 0.0, {"calcium_mg": 208.0}, ["cottage cheese"], "raw"),
        ("Dal Tadka", "legumes", True, 180.0, 1.02, ["vegetarian", "vegan"], 118, 6.4, 15.2, 3.6, 3.8, {"iron_mg": 1.9, "magnesium_mg": 32.0}, ["toor dal", "yellow dal"], "cooked"),
        ("Whole Wheat Roti", "grains", True, 40.0, 0.65, ["vegetarian", "vegan"], 264, 9.2, 51.0, 2.4, 7.2, {"iron_mg": 2.6, "magnesium_mg": 65.0}, ["chapati", "phulka"], "cooked"),
        ("Rolled Oats", "grains", False, 50.0, 0.45, ["vegetarian", "vegan"], 379, 13.2, 67.7, 6.5, 10.1, {"magnesium_mg": 138.0, "iron_mg": 4.3}, ["oats", "oatmeal"], "raw"),
        ("Carrot", "vegetables", False, 30.0, 0.64, ["vegetarian", "vegan"], 41, 0.9, 9.6, 0.2, 2.8, {"vitamin_a_mcg": 835.0}, ["gajar"], "raw"),
        ("Cooking Oil", "fats", False, 10.0, 0.92, ["vegetarian", "vegan"], 884, 0.0, 0.0, 100.0, 0.0, {"vitamin_e_mg": 14.0}, ["oil", "vegetable oil"], "raw"),
        ("Soy Sauce", "condiments", False, 10.0, 1.15, ["vegetarian", "vegan"], 53, 8.1, 4.9, 0.6, 0.8, {"sodium_mg": 5493.0}, ["soya sauce"], "raw"),
        ("Banana", "fruits", False, 118.0, 0.94, ["vegetarian", "vegan"], 89, 1.1, 22.8, 0.3, 2.6, {"potassium_mg": 358.0, "vitamin_b6_mg": 0.4}, ["kela"], "raw"),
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
        basis,
    ) in catalog:
        food = Food(
            source_id=vital_curated.id if is_in else usda.id,
            canonical_name=name,
            category=cat,
            is_indian_dish=is_in,
            default_serving_g=serv,
            density_g_per_ml=dens,
            dietary_tags=tags,
            nutrient_basis=basis,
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


def search_foods(db: Session, query: str, limit: int = 20) -> list[dict[str, Any]]:
    """Search commercially licensed active foods by canonical name or regional alias."""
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
    results: list[dict[str, Any]] = []
    for f in foods:
        n = f.nutrients
        results.append(
            {
                "id": f.id,
                "canonical_name": f.canonical_name,
                "category": f.category,
                "is_indian_dish": f.is_indian_dish,
                "nutrient_basis": f.nutrient_basis,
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
