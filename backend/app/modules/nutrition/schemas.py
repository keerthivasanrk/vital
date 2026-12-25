"""Pydantic schemas for Nutrition Intelligence, Utensils, Recipes, Bowl Estimation, and Meals."""

from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator


class BowlEstimateRequest(BaseModel):
    food_id: str
    mode: Literal["basic", "intermediate", "advanced"] = "basic"
    fill_ratio: float = Field(default=0.85, ge=0.1, le=1.0)
    utensil_preset: str = "medium_bowl"
    top_diameter_cm: float | None = Field(default=None, gt=2, lt=60)
    bottom_diameter_cm: float | None = Field(default=None, gt=1, lt=60)
    height_cm: float | None = Field(default=None, gt=1, lt=40)
    depth_volume_ml: float | None = Field(default=None, gt=5, lt=5000)


class UtensilPresetInput(BaseModel):
    utensil_key: str = Field(min_length=1, max_length=48)
    label: str | None = Field(default=None, max_length=80)
    volume_ml: float = Field(gt=0, le=5000)
    is_default: bool | None = None


class UtensilUpsertRequest(BaseModel):
    presets: list[UtensilPresetInput] = Field(min_length=1)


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
    dietary_tags: list[str] = Field(default_factory=list)
    prep_minutes: int = Field(default=25, ge=1, le=600)
    ingredients: list[RecipeIngredientInput] = Field(min_length=1)


class RecipeUpdateRequest(BaseModel):
    name: str | None = None
    servings: float | None = Field(default=None, gt=0, le=50)
    cooking_method: str | None = None
    cooking_richness: Literal["home_light", "standard", "restaurant_rich"] | None = None
    dietary_tags: list[str] | None = None
    prep_minutes: int | None = Field(default=None, ge=1, le=600)
    ingredients: list[RecipeIngredientInput] | None = None


class SaveMealAsRecipeRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    servings: float | None = Field(default=None, gt=0, le=50)
    cooking_method: str = "as_entered"
    cooking_richness: Literal["home_light", "standard", "restaurant_rich"] | None = None
    dietary_tags: list[str] = Field(default_factory=list)
    prep_minutes: int = Field(default=25, ge=1, le=600)


class MealItemInput(BaseModel):
    food_id: str | None = None
    display_name: str
    quantity_g: float | None = Field(default=None, gt=0, lt=5000)
    unit: str | None = Field(default=None, max_length=24)
    serving_count: float | None = Field(default=None, gt=0, lt=100)
    added_oil_g: float = Field(default=0.0, ge=0, lt=500)
    method_tag: str | None = Field(default=None, max_length=32)
    bowl_mode: str | None = None
    confidence_low_g: float | None = None
    confidence_high_g: float | None = None
    detected_label: str | None = None

    @model_validator(mode="after")
    def ensure_quantity_or_unit(self) -> "MealItemInput":
        if self.quantity_g is None and not (self.unit and self.unit.strip()):
            raise ValueError("Either quantity_g or unit must be provided for a meal item.")
        return self


class MealCreateRequest(BaseModel):
    meal_type: Literal["breakfast", "lunch", "snack", "dinner", "other"]
    input_method: Literal["camera", "voice", "text", "barcode", "recipe"] = "camera"
    evidence_id: str | None = None
    cooking_richness: Literal["home_light", "standard", "restaurant_rich"] = "standard"
    shared_servings: float = Field(default=1.0, ge=1.0, le=50.0)
    consumed_fraction: float = Field(default=1.0, gt=0.0, le=1.0)
    is_fasting_day: bool = False
    entry_metadata: dict[str, Any] = Field(default_factory=dict)
    items: list[MealItemInput] = Field(min_length=1)


class MealUpdateRequest(BaseModel):
    meal_type: Literal["breakfast", "lunch", "snack", "dinner", "other"] | None = None
    cooking_richness: Literal["home_light", "standard", "restaurant_rich"] | None = None
    shared_servings: float | None = Field(default=None, ge=1.0, le=50.0)
    consumed_fraction: float | None = Field(default=None, gt=0.0, le=1.0)
    is_fasting_day: bool | None = None
    entry_metadata: dict[str, Any] | None = None
    items: list[MealItemInput] | None = Field(default=None, min_length=1)


class CopyYesterdayRequest(BaseModel):
    meal_type: Literal["breakfast", "lunch", "snack", "dinner", "other"] | None = None


class FoodRecognitionRequest(BaseModel):
    evidence_id: str | None = None
    detected_hints: list[str] = Field(default_factory=list)
    bowl_mode: Literal["basic", "intermediate", "advanced"] = "basic"
    utensil_preset: str = "medium_bowl"
    cooking_richness: Literal["home_light", "standard", "restaurant_rich"] = "standard"
    save_evidence: bool = False
    portion_tier: Literal["small", "medium", "large"] = "medium"


class VoiceMealParseRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    language: str = Field(default="en-IN", max_length=24)


class LabelOcrParseRequest(BaseModel):
    raw_text: str = Field(min_length=3, max_length=10000)


class CustomFoodCreateRequest(BaseModel):
    canonical_name: str = Field(min_length=2, max_length=160)
    category: str = Field(default="composite", min_length=2, max_length=64)
    nutrient_basis: Literal["raw", "cooked"] = "cooked"
    default_serving_g: float = Field(default=100.0, gt=0, le=2000)
    density_g_per_ml: float | None = Field(default=None, gt=0.1, le=3.0)
    is_indian_dish: bool = True
    calories_per_100g: float = Field(ge=0, le=950)
    protein_g_per_100g: float = Field(ge=0, le=100)
    carbs_g_per_100g: float = Field(ge=0, le=100)
    fat_g_per_100g: float = Field(ge=0, le=100)
    fibre_g_per_100g: float = Field(default=0.0, ge=0, le=100)
    micronutrients_per_100g: dict[str, float] = Field(default_factory=dict)
    dietary_tags: list[str] = Field(default_factory=list)
    allergens: list[str] = Field(default_factory=list)
    aliases: list[str] = Field(default_factory=list)
    serving_options: dict[str, float] = Field(default_factory=dict)
    barcode: str | None = Field(default=None, max_length=64)


class FoodErrorReportRequest(BaseModel):
    issue_type: str = Field(min_length=2, max_length=48)
    description: str = Field(min_length=3, max_length=512)
    suggested_correction: dict[str, Any] = Field(default_factory=dict)
