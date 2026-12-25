"""SQLAlchemy models for the Nutrition domain."""

from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, JSONVariant, new_uuid, utcnow
from app.modules.nutrition.models_extras import (
    FoodErrorReport,
    MealPlan,
    MealPlanItem,
    NutritionChallengeLog,
    SupplementAndFastingLog,
    UserUtensilPreset,
)

__all__ = [
    "CookingYieldFactor",
    "Food",
    "FoodAlias",
    "FoodErrorReport",
    "FoodNutrient",
    "FoodSource",
    "Meal",
    "MealItem",
    "MealPlan",
    "MealPlanItem",
    "NutritionChallengeLog",
    "Recipe",
    "RecipeIngredient",
    "SupplementAndFastingLog",
    "UserFoodCorrection",
    "UserUtensilPreset",
]


class FoodSource(Base):
    __tablename__ = "food_sources"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    license_type: Mapped[str] = mapped_column(String(64), nullable=False)
    commercial_allowed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    attribution: Mapped[str | None] = mapped_column(String(255), nullable=True)


class Food(Base):
    __tablename__ = "foods"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    source_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("food_sources.id", ondelete="RESTRICT"), nullable=False
    )
    canonical_name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    barcode: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True, index=True)
    is_indian_dish: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    default_serving_g: Mapped[float] = mapped_column(Float, nullable=False, default=100.0)
    density_g_per_ml: Mapped[float] = mapped_column(Float, nullable=False, default=0.95)
    dietary_tags: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    nutrient_basis: Mapped[str] = mapped_column(String(16), nullable=False, default="cooked")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allergens: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    available_nutrients: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    serving_options: Mapped[dict[str, float] | list[Any]] = mapped_column(
        JSONVariant, nullable=False, default=dict
    )
    moderation_status: Mapped[str] = mapped_column(String(24), nullable=False, default="approved")
    created_by_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    nutrients: Mapped["FoodNutrient | None"] = relationship(
        back_populates="food", uselist=False, cascade="all, delete-orphan"
    )
    aliases: Mapped[list["FoodAlias"]] = relationship(
        back_populates="food", cascade="all, delete-orphan"
    )


class FoodAlias(Base):
    __tablename__ = "food_aliases"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    food_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("foods.id", ondelete="CASCADE"), nullable=False, index=True
    )
    alias_name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    region_or_language: Mapped[str] = mapped_column(String(32), nullable=False, default="en-IN")

    food: Mapped[Food] = relationship(back_populates="aliases")


class FoodNutrient(Base):
    __tablename__ = "food_nutrients"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    food_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("foods.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    calories_per_100g: Mapped[float] = mapped_column(Float, nullable=False)
    protein_g_per_100g: Mapped[float] = mapped_column(Float, nullable=False)
    carbs_g_per_100g: Mapped[float] = mapped_column(Float, nullable=False)
    fat_g_per_100g: Mapped[float] = mapped_column(Float, nullable=False)
    fibre_g_per_100g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    micronutrients_per_100g: Mapped[dict[str, float]] = mapped_column(
        JSONVariant, nullable=False, default=dict
    )

    food: Mapped[Food] = relationship(back_populates="nutrients")


class CookingYieldFactor(Base):
    __tablename__ = "cooking_yield_factors"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    ingredient_category: Mapped[str] = mapped_column(String(64), nullable=False)
    cooking_method: Mapped[str] = mapped_column(String(64), nullable=False)
    raw_to_cooked_ratio: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    added_oil_factor_per_100g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)


class Recipe(Base):
    __tablename__ = "recipes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    servings: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    cooking_method: Mapped[str] = mapped_column(String(64), nullable=False, default="pan_cooked")
    is_curated_template: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cooking_richness: Mapped[str] = mapped_column(String(24), nullable=False, default="standard")
    dietary_tags: Mapped[list[str]] = mapped_column(JSONVariant, nullable=False, default=list)
    prep_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=25)
    nutrition_summary: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    ingredients: Mapped[list["RecipeIngredient"]] = relationship(
        back_populates="recipe", cascade="all, delete-orphan"
    )


class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredients"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    recipe_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("recipes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    food_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("foods.id", ondelete="RESTRICT"), nullable=False
    )
    weight_g: Mapped[float] = mapped_column(Float, nullable=False)
    is_raw_weight: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cooking_method: Mapped[str] = mapped_column(String(64), nullable=False, default="as_entered")

    recipe: Mapped[Recipe] = relationship(back_populates="ingredients")


class Meal(Base):
    __tablename__ = "meals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    meal_type: Mapped[str] = mapped_column(String(32), nullable=False)
    input_method: Mapped[str] = mapped_column(String(32), nullable=False, default="camera")
    evidence_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    cooking_richness: Mapped[str] = mapped_column(String(32), nullable=False, default="standard")
    shared_servings: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    consumed_fraction: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    is_fasting_day: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    entry_metadata: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False, default=dict)
    total_calories: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    total_protein_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    total_carbs_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    total_fat_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    total_fibre_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    micronutrients: Mapped[dict[str, float]] = mapped_column(JSONVariant, nullable=False, default=dict)
    logged_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    items: Mapped[list["MealItem"]] = relationship(
        back_populates="meal", cascade="all, delete-orphan"
    )


class MealItem(Base):
    __tablename__ = "meal_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    meal_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("meals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    food_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    quantity_g: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str | None] = mapped_column(String(24), nullable=True)
    serving_count: Mapped[float | None] = mapped_column(Float, nullable=True)
    added_oil_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    method_tag: Mapped[str | None] = mapped_column(String(32), nullable=True)
    bowl_mode: Mapped[str | None] = mapped_column(String(24), nullable=True)
    confidence_low_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    confidence_high_g: Mapped[float | None] = mapped_column(Float, nullable=True)
    calories: Mapped[float] = mapped_column(Float, nullable=False)
    protein_g: Mapped[float] = mapped_column(Float, nullable=False)
    carbs_g: Mapped[float] = mapped_column(Float, nullable=False)
    fat_g: Mapped[float] = mapped_column(Float, nullable=False)
    fibre_g: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    meal: Mapped[Meal] = relationship(back_populates="items")


class UserFoodCorrection(Base):
    __tablename__ = "user_food_corrections"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    detected_label: Mapped[str] = mapped_column(String(160), nullable=False)
    corrected_food_id: Mapped[str] = mapped_column(String(36), nullable=False)
    preferred_portion_g: Mapped[float] = mapped_column(Float, nullable=False)
    correction_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

