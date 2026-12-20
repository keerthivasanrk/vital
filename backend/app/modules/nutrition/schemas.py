"""Pydantic schemas for Nutrition Intelligence, Recipes, Bowl Estimation, and Meals."""

from typing import Literal

from pydantic import BaseModel, Field


class BowlEstimateRequest(BaseModel):
    food_id: str
    mode: Literal["basic", "intermediate", "advanced"] = "basic"
    fill_ratio: float = Field(default=0.85, ge=0.1, le=1.0)
    utensil_preset: str = "medium_bowl"
    top_diameter_cm: float | None = Field(default=None, gt=2, lt=60)
    bottom_diameter_cm: float | None = Field(default=None, gt=1, lt=60)
    height_cm: float | None = Field(default=None, gt=1, lt=40)
    depth_volume_ml: float | None = Field(default=None, gt=5, lt=5000)


class RecipeIngredientInput(BaseModel):
    food_id: str
    weight_g: float = Field(gt=0, lt=10000)
    is_raw_weight: bool = False
    cooking_method: str = "as_entered"


class RecipeCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    servings: float = Field(default=1.0, gt=0, le=50)
    cooking_method: str = "pan_cooked"
    cooking_richness: Literal["home_light", "standard", "restaurant_rich"] = "standard"
    ingredients: list[RecipeIngredientInput] = Field(min_length=1)


class RecipeUpdateRequest(BaseModel):
    name: str | None = None
    servings: float | None = Field(default=None, gt=0, le=50)
    cooking_method: str | None = None
    cooking_richness: Literal["home_light", "standard", "restaurant_rich"] = "standard"
    ingredients: list[RecipeIngredientInput] | None = None


class MealItemInput(BaseModel):
    food_id: str | None = None
    display_name: str
    quantity_g: float = Field(gt=0, lt=5000)
    bowl_mode: str | None = None
    confidence_low_g: float | None = None
    confidence_high_g: float | None = None
    detected_label: str | None = None


class MealCreateRequest(BaseModel):
    meal_type: Literal["breakfast", "lunch", "snack", "dinner", "other"]
    input_method: Literal["camera", "voice", "text", "barcode", "recipe"] = "camera"
    evidence_id: str | None = None
    cooking_richness: Literal["home_light", "standard", "restaurant_rich"] = "standard"
    items: list[MealItemInput] = Field(min_length=1)


class FoodRecognitionRequest(BaseModel):
    evidence_id: str | None = None
    detected_hints: list[str] = Field(default_factory=list)
    bowl_mode: Literal["basic", "intermediate", "advanced"] = "basic"
    utensil_preset: str = "medium_bowl"
    cooking_richness: Literal["home_light", "standard", "restaurant_rich"] = "standard"

