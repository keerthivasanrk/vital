import type { components } from "@/src/lib/api-generated";

export * from "@/src/lib/api/fitnessNutritionPhase3PlannerTypes";

type OpenApiSchemas = components["schemas"];
type RawCustomFood = OpenApiSchemas["CustomFoodCreateRequest"];

export interface NutrientContributor {
  readonly display_name: string;
  readonly amount: number;
  readonly unit: string;
  readonly share_pct: number;
}

export interface NutritionSummaryAdherence {
  readonly calories_pct: number;
  readonly protein_pct: number;
  readonly carbs_pct: number;
  readonly fat_pct: number;
  readonly fibre_pct: number;
}

export type MealUpdateInput = Omit<OpenApiSchemas["MealUpdateRequest"], "items"> & {
  readonly items?: readonly (Omit<OpenApiSchemas["MealItemInput"], "added_oil_g"> & {
    readonly added_oil_g?: number;
  })[] | null;
};
export type SaveMealAsRecipeInput = Partial<OpenApiSchemas["SaveMealAsRecipeRequest"]>;
export type CustomFoodCreateInput = Omit<
  RawCustomFood,
  "category" | "default_serving_g" | "fibre_g_per_100g" | "is_indian_dish" | "nutrient_basis"
> & {
  readonly category?: RawCustomFood["category"];
  readonly default_serving_g?: RawCustomFood["default_serving_g"];
  readonly fibre_g_per_100g?: RawCustomFood["fibre_g_per_100g"];
  readonly is_indian_dish?: RawCustomFood["is_indian_dish"];
  readonly nutrient_basis?: RawCustomFood["nutrient_basis"];
};
export type FoodErrorReportInput = OpenApiSchemas["FoodErrorReportRequest"];
export type UtensilUpsertInput = OpenApiSchemas["UtensilUpsertRequest"];

export interface FoodSearchOptions {
  readonly dietary_tag?: string;
  readonly jain_only?: boolean;
  readonly fasting_ok?: boolean;
  readonly limit?: number;
}

export interface FoodServingOption {
  readonly unit: string;
  readonly label?: string;
  readonly grams: number;
}

export interface OfflineFoodEntry {
  readonly id: string;
  readonly canonical_name: string;
  readonly category: string;
  readonly is_indian_dish: boolean;
  readonly nutrient_basis: "raw" | "cooked" | string;
  readonly default_serving_g: number;
  readonly density_g_per_ml: number;
  readonly calories_per_100g: number;
  readonly protein_g_per_100g: number;
  readonly carbs_g_per_100g: number;
  readonly fat_g_per_100g: number;
  readonly fibre_g_per_100g: number;
  readonly dietary_tags: readonly string[];
  readonly allergens: readonly string[];
  readonly available_nutrients: readonly string[];
  readonly serving_options: Readonly<Record<string, number>>;
  readonly verified: boolean;
  readonly moderation_status: string;
  readonly barcode?: string | null;
  readonly source_code: string;
  readonly source_attribution?: string | null;
  readonly aliases: readonly string[];
  readonly micronutrients_per_100g?: Readonly<Record<string, number>>;
  readonly match_score?: number;
}

export interface FoodDetailNutrientEntry {
  readonly key: string;
  readonly label: string;
  readonly category: string;
  readonly unit: string;
  readonly value_per_100g: number | null;
  readonly available: boolean;
}

export interface FoodSourceMeta {
  readonly code: string;
  readonly name: string;
  readonly license_type: string;
  readonly commercial_allowed: boolean;
  readonly attribution: string | null;
}

export interface FoodDetailResponse extends Omit<OfflineFoodEntry, "aliases"> {
  readonly aliases: readonly {
    readonly alias_name: string;
    readonly region_or_language?: string | null;
  }[];
  readonly servings: Readonly<Record<string, number>>;
  readonly source: FoodSourceMeta;
  readonly nutrients_per_100g: Readonly<Record<string, number | null>>;
  readonly nutrients_24: readonly FoodDetailNutrientEntry[];
}

export interface OfflineDensityTables {
  readonly attribution: string;
  readonly default_g_per_ml: number;
  readonly by_category: Readonly<Record<string, number>>;
  readonly overrides: Readonly<Record<string, number>>;
  readonly utensils_ml: Readonly<Record<string, number>>;
  readonly pieces_g: Readonly<Record<string, number>>;
}

export interface OfflineCatalogPayload {
  readonly version: string;
  readonly foods: readonly OfflineFoodEntry[];
  readonly aliases: readonly {
    readonly food_id: string;
    readonly alias_name: string;
    readonly region_or_language?: string | null;
  }[];
  readonly servings: Readonly<Record<string, Readonly<Record<string, number>>>>;
  readonly yields: readonly {
    readonly ingredient_category: string;
    readonly cooking_method: string;
    readonly raw_to_cooked_ratio: number;
    readonly added_oil_factor_per_100g: number;
  }[];
  readonly densities: OfflineDensityTables;
  readonly sources: readonly FoodSourceMeta[];
}

export interface UtensilPresetItem {
  readonly utensil_key: string;
  readonly label: string;
  readonly volume_ml: number;
  readonly is_default: boolean;
  readonly is_customized?: boolean;
  readonly updated_at?: string | null;
}

export interface UserUtensilsResponse {
  readonly presets: readonly UtensilPresetItem[];
  readonly volumes_ml: Readonly<Record<string, number>>;
}

export interface MealItemDetail {
  readonly id: string;
  readonly food_id: string | null;
  readonly display_name: string;
  readonly quantity_g: number;
  readonly unit: string | null;
  readonly serving_count: number | null;
  readonly added_oil_g: number;
  readonly method_tag: string | null;
  readonly bowl_mode: string | null;
  readonly confidence_low_g: number | null;
  readonly confidence_high_g: number | null;
  readonly calories: number;
  readonly protein_g: number;
  readonly carbs_g: number;
  readonly fat_g: number;
  readonly fibre_g: number;
}

export interface MealDetailResponse {
  readonly id: string;
  readonly meal_type: string;
  readonly input_method: string;
  readonly evidence_id: string | null;
  readonly cooking_richness: string;
  readonly shared_servings: number;
  readonly consumed_fraction: number;
  readonly is_fasting_day: boolean;
  readonly entry_metadata: Readonly<Record<string, unknown>>;
  readonly total_calories: number;
  readonly total_protein_g: number;
  readonly total_carbs_g: number;
  readonly total_fat_g: number;
  readonly total_fibre_g: number;
  readonly micronutrients: Readonly<Record<string, number>>;
  readonly logged_at: string;
  readonly items: readonly MealItemDetail[];
}

export interface CopyYesterdayResponse {
  readonly source_date: string;
  readonly target_date: string;
  readonly copied_count: number;
  readonly meals: readonly MealDetailResponse[];
}
