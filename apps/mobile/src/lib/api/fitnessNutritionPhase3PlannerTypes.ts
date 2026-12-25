import type { components } from "@/src/lib/api-generated";
import type { FoodDetailResponse } from "@/src/lib/api/fitnessNutritionPhase3Types";

type OpenApiSchemas = components["schemas"];

export type TargetMode = "recommended" | "custom";
export type MealSlot = "breakfast" | "lunch" | "snack" | "dinner";
export type MealPlanGenerateInput = Partial<OpenApiSchemas["MealPlanGenerateRequest"]>;
export type MealPlanSwapInput = OpenApiSchemas["MealPlanSwapRequest"];
export type CleanPlateLogInput = Partial<OpenApiSchemas["CleanPlateLogRequest"]>;
export type SupplementFastingCreateInput = OpenApiSchemas["SupplementFastingLogRequest"];

export interface VoiceParsedItem {
  readonly food_id: string | null;
  readonly canonical_name: string;
  readonly raw_segment: string;
  readonly grams: number;
  readonly quantity_g: number;
  readonly confidence_low_g: number;
  readonly confidence_high_g: number;
  readonly unit: string;
  readonly quantity: number;
  readonly unit_basis: string;
  readonly match_confidence: number;
  readonly added_oil_g: number;
  readonly calories: number;
  readonly protein_g: number;
  readonly carbs_g: number;
  readonly fat_g: number;
  readonly fibre_g: number;
  readonly macros: {
    readonly protein_g: number;
    readonly carbs_g: number;
    readonly fat_g: number;
    readonly fibre_g: number;
  };
}

export interface VoiceMealParseResponse {
  readonly raw_text: string;
  readonly language: string;
  readonly parsed_items: readonly VoiceParsedItem[];
  readonly unmatched_segments: readonly string[];
  readonly needs_confirmation: boolean;
  readonly attribution: string;
  readonly source_attributions: readonly string[];
  readonly totals: {
    readonly calories: number;
    readonly protein_g: number;
    readonly carbs_g: number;
    readonly fat_g: number;
    readonly fibre_g: number;
  };
}

export type BarcodeLookupResponse = FoodDetailResponse & { readonly cached?: boolean };

export interface LabelOcrParseResponse {
  readonly serving_size_g: number | null;
  readonly basis: "per_100g" | "per_serving" | "unknown" | string;
  readonly calories: number | null;
  readonly protein_g: number | null;
  readonly carbs_g: number | null;
  readonly sugar_g: number | null;
  readonly saturated_fat_g: number | null;
  readonly fat_g: number | null;
  readonly fibre_g: number | null;
  readonly sodium_mg: number | null;
  readonly iron_mg: number | null;
  readonly calcium_mg: number | null;
  readonly per_100g: Readonly<Record<string, number | null>>;
  readonly extracted_fields_count: number;
  readonly needs_confirmation: boolean;
  readonly confidence_flags: {
    readonly has_basis: boolean;
    readonly has_serving_size: boolean;
    readonly calories_kcal_consistency: boolean;
    readonly overall_confidence: "low" | "medium" | "high" | string;
    readonly warnings: readonly string[];
  };
}

export interface FoodErrorReportResponse {
  readonly id: string;
  readonly food_id: string;
  readonly canonical_name: string;
  readonly reporter_user_id: string;
  readonly issue_type: string;
  readonly description: string;
  readonly suggested_correction: Readonly<Record<string, unknown>>;
  readonly status: string;
  readonly created_at: string;
}

export interface NextMealSuggestion {
  readonly option_id: string;
  readonly kind: "recipe" | "food" | string;
  readonly food_id: string | null;
  readonly recipe_id: string | null;
  readonly title: string;
  readonly slot: string;
  readonly serving_label: string;
  readonly calories: number;
  readonly protein_g: number;
  readonly carbs_g: number;
  readonly fat_g: number;
  readonly fibre_g: number;
  readonly why_this_fits: string;
  readonly prep_minutes: number;
  readonly dietary_tags: readonly string[];
}

export interface NextMealResponse {
  readonly headline: string;
  readonly slot: string;
  readonly no_numbers_mode: boolean;
  readonly conservative_mode: boolean;
  readonly remaining: {
    readonly calories: number;
    readonly protein_g: number;
    readonly carbs_g: number;
    readonly fat_g: number;
  } | null;
  readonly options: readonly NextMealSuggestion[];
}

export interface MealPlanItem {
  readonly id: string;
  readonly day_index: number;
  readonly slot: string;
  readonly title: string;
  readonly food_id: string | null;
  readonly recipe_id: string | null;
  readonly calories: number;
  readonly protein_g: number;
  readonly carbs_g: number;
  readonly fat_g: number;
  readonly prep_minutes: number;
  readonly estimated_cost_inr: number;
  readonly swapped_from: string | null;
}

export interface ShoppingListEntry {
  readonly item_name: string;
  readonly total_servings: number;
  readonly estimated_cost_inr: number;
  readonly days: readonly number[];
}

export type ShoppingListCategory = readonly ShoppingListEntry[];

export interface MealPlanResponse {
  readonly id: string;
  readonly week_start_date: string;
  readonly dietary_pattern: string | null;
  readonly budget_inr_per_day: number | null;
  readonly max_prep_minutes: number;
  readonly total_estimated_cost_inr: number;
  readonly created_at: string;
  readonly items: readonly MealPlanItem[];
  readonly shopping_list: Readonly<Record<string, ShoppingListCategory>>;
  readonly swapped_item_id?: string;
}

export interface CleanPlateStatus {
  readonly challenge_code: string;
  readonly today: string;
  readonly completed_days: number;
  readonly target_days: number;
  readonly progress_pct: number;
  readonly logged_today: boolean;
  readonly grace_message: string;
  readonly recent_logs: readonly {
    readonly id: string;
    readonly log_date: string;
    readonly completed: boolean;
    readonly note: string | null;
    readonly created_at: string;
  }[];
}

export interface SupplementFastingLogItem {
  readonly id: string;
  readonly entry_kind: "supplement" | "fasting" | "alcohol" | string;
  readonly name: string;
  readonly dose_value: number | null;
  readonly dose_unit: string | null;
  readonly nutrients_json: Readonly<Record<string, number>>;
  readonly tul_warning: string | null;
  readonly logged_at: string;
  readonly is_fasting_day?: boolean;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly fasting_note?: string;
  readonly standard_drinks?: number;
  readonly ethanol_g?: number;
  readonly ethanol_kcal?: number;
  readonly hydration_note?: string;
}

export interface SupplementFastingListResponse {
  readonly items: readonly SupplementFastingLogItem[];
  readonly fasting_today: boolean;
  readonly has_tul_warnings: boolean;
}

export interface ResetTargetsResponse {
  readonly id?: string;
  readonly formula_version: string;
  readonly engine_version?: string;
  readonly calorie_target_kcal?: number | null;
  readonly calorie_range_min?: number | null;
  readonly calorie_range_max?: number | null;
  readonly protein_g?: number | null;
  readonly carbs_g?: number | null;
  readonly fat_g?: number | null;
  readonly fibre_g?: number | null;
  readonly hydration_ml: number;
  readonly daily_steps_target: number;
  readonly conservative_mode?: boolean;
  readonly safety_adjustments?: readonly string[];
  readonly is_custom_override: boolean;
  readonly target_mode: TargetMode;
  readonly adjustment_reason: string;
}
