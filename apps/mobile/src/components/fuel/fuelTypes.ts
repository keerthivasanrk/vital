import type {
  AuraPlanResponse,
  FoodDetailResponse,
  FoodItem,
  FoodSearchOptions,
  MealItemCreateInput,
  NutritionSummary,
  OfflineCatalogPayload,
  OfflineFoodEntry,
} from "@/src/lib/api";
import type { CookingRichness, FoodUnit, MealType } from "@/src/lib/copy";
import type { DraftMealItemInput } from "@/src/lib/mealBuilderMath";

export type FuelTabId = "overview" | "builder" | "micros" | "history";
export type DietaryFilterId = "all" | "vegetarian" | "eggitarian" | "vegan" | "jain" | "fasting";
export type FuelQuickSheetId =
  | null
  | "voice"
  | "barcode"
  | "next_meal"
  | "targets"
  | "utensils"
  | "custom_food"
  | "report_error";

export const BUILDER_UNITS: readonly FoodUnit[] = [
  "grams",
  "small_katori",
  "medium_bowl",
  "large_bowl",
  "cup",
  "tbsp",
  "tsp",
  "glass",
  "roti",
  "piece",
];

export const CONSUMED_FRACTION_OPTIONS: readonly { readonly value: number; readonly label: string }[] = [
  { value: 0.25, label: "1/4" },
  { value: 0.5, label: "1/2" },
  { value: 0.75, label: "3/4" },
  { value: 1, label: "Full" },
];

export const DIETARY_FILTERS: readonly { readonly id: DietaryFilterId; readonly label: string }[] = [
  { id: "all", label: "All" },
  { id: "vegetarian", label: "Veg" },
  { id: "eggitarian", label: "Eggitarian" },
  { id: "vegan", label: "Vegan" },
  { id: "jain", label: "Jain" },
  { id: "fasting", label: "Fasting" },
];

export interface DraftBuilderItem {
  readonly id: string;
  readonly food: OfflineFoodEntry | null;
  readonly food_id: string | null;
  readonly display_name: string;
  readonly unit: FoodUnit;
  readonly serving_count: number;
  readonly quantity_g: number;
  readonly added_oil_g: number;
  readonly calories_per_100g: number;
  readonly protein_g_per_100g: number;
  readonly carbs_g_per_100g: number;
  readonly fat_g_per_100g: number;
  readonly fibre_g_per_100g: number;
  readonly nutrient_basis: string;
}

export interface CustomFoodDraft {
  readonly canonical_name: string;
  readonly category: string;
  readonly default_serving_g: string;
  readonly calories_per_100g: string;
  readonly protein_g_per_100g: string;
  readonly carbs_g_per_100g: string;
  readonly fat_g_per_100g: string;
  readonly fibre_g_per_100g: string;
  readonly barcode: string;
  readonly vegetarian: boolean;
  readonly jainSafe: boolean;
}

export const EMPTY_CUSTOM_FOOD_DRAFT: CustomFoodDraft = {
  canonical_name: "",
  category: "composite",
  default_serving_g: "100",
  calories_per_100g: "",
  protein_g_per_100g: "",
  carbs_g_per_100g: "",
  fat_g_per_100g: "",
  fibre_g_per_100g: "0",
  barcode: "",
  vegetarian: true,
  jainSafe: false,
};

export function isNoNumbersActive(
  summary: NutritionSummary | null,
  auraPlan: AuraPlanResponse | null
): boolean {
  if (summary?.no_numbers_mode || auraPlan?.no_numbers_mode) return true;
  if (summary && summary.calorie_range === null) return true;
  if (auraPlan && auraPlan.calorie_range === null) return true;
  return false;
}

export function buildFoodFilterOptions(filter: DietaryFilterId): FoodSearchOptions {
  if (filter === "jain") return { jain_only: true, limit: 25 };
  if (filter === "fasting") return { fasting_ok: true, limit: 25 };
  if (filter === "all") return { limit: 25 };
  return { dietary_tag: filter, limit: 25 };
}

function toOfflineFoodEntry(food: FoodItem | OfflineFoodEntry | FoodDetailResponse): OfflineFoodEntry {
  const aliases = (food.aliases ?? []).map((a) => (typeof a === "string" ? a : a.alias_name));
  return {
    id: food.id,
    canonical_name: food.canonical_name,
    category: food.category,
    is_indian_dish: Boolean(food.is_indian_dish),
    nutrient_basis: food.nutrient_basis ?? "cooked",
    default_serving_g: food.default_serving_g,
    density_g_per_ml: food.density_g_per_ml ?? 0.95,
    calories_per_100g: food.calories_per_100g,
    protein_g_per_100g: food.protein_g_per_100g,
    carbs_g_per_100g: food.carbs_g_per_100g ?? 0,
    fat_g_per_100g: food.fat_g_per_100g ?? 0,
    fibre_g_per_100g: food.fibre_g_per_100g ?? 0,
    dietary_tags: food.dietary_tags ?? [],
    allergens: food.allergens ?? [],
    available_nutrients: "available_nutrients" in food ? food.available_nutrients : [],
    serving_options: food.serving_options ?? { serving: food.default_serving_g },
    verified: "verified" in food ? food.verified : true,
    moderation_status: "moderation_status" in food ? food.moderation_status : "approved",
    barcode: "barcode" in food ? food.barcode : null,
    source_code: food.source_code ?? "VITAL_CURATED_IN",
    source_attribution: food.source_attribution ?? null,
    aliases,
  };
}

export function foodToDraftItem(
  food: FoodItem | OfflineFoodEntry | FoodDetailResponse,
  unit: FoodUnit = "grams",
  servingCount = 1
): DraftBuilderItem {
  const entry = toOfflineFoodEntry(food);
  return {
    id: `${food.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    food: entry,
    food_id: food.id,
    display_name: food.canonical_name,
    unit,
    serving_count: servingCount,
    quantity_g: food.default_serving_g || 100,
    added_oil_g: 0,
    calories_per_100g: entry.calories_per_100g,
    protein_g_per_100g: entry.protein_g_per_100g,
    carbs_g_per_100g: entry.carbs_g_per_100g,
    fat_g_per_100g: entry.fat_g_per_100g,
    fibre_g_per_100g: entry.fibre_g_per_100g,
    nutrient_basis: entry.nutrient_basis,
  };
}

export function draftItemToNutritionInput(item: DraftBuilderItem): DraftMealItemInput {
  const isGrams = item.unit === "grams";
  return {
    food: item.food,
    display_name: item.display_name,
    unit: item.unit,
    serving_count: isGrams ? null : item.serving_count,
    quantity_g: isGrams ? item.quantity_g : null,
    added_oil_g: item.added_oil_g,
    calories_per_100g: item.calories_per_100g,
    protein_g_per_100g: item.protein_g_per_100g,
    carbs_g_per_100g: item.carbs_g_per_100g,
    fat_g_per_100g: item.fat_g_per_100g,
    fibre_g_per_100g: item.fibre_g_per_100g,
    nutrient_basis: item.nutrient_basis,
  };
}

export function draftItemToApiMealItem(
  item: DraftBuilderItem,
  computedPotGrams: number
): MealItemCreateInput {
  const isGrams = item.unit === "grams";
  return {
    food_id: item.food_id,
    display_name: item.display_name,
    quantity_g: computedPotGrams,
    unit: isGrams ? "g" : item.unit,
    serving_count: isGrams ? null : item.serving_count,
    added_oil_g: item.added_oil_g,
  };
}

export function findOfflineCatalogMatch(
  catalog: OfflineCatalogPayload | null,
  foodId: string | null
): OfflineFoodEntry | null {
  if (!catalog || !foodId) return null;
  return catalog.foods.find((f) => f.id === foodId) ?? null;
}

export type FuelMealSlotType = Exclude<MealType, "other">;
export type FuelMealRichness = CookingRichness;
