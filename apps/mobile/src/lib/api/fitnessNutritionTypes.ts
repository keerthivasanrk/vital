import type { components } from "@/src/lib/api-generated";
import type {
  NutrientContributor,
  NutritionSummaryAdherence,
} from "@/src/lib/api/fitnessNutritionPhase3Types";

type OpenApiSchemas = components["schemas"];
type RawMealCreate = OpenApiSchemas["MealCreateRequest"];
type RawMealItemInput = OpenApiSchemas["MealItemInput"];
export type WorkoutGenerateInput = OpenApiSchemas["WorkoutGenerateRequest"];
export type WorkoutSessionUpdateInput = OpenApiSchemas["WorkoutSessionUpdateRequest"];
export type FoodRecognitionInput = OpenApiSchemas["FoodRecognitionRequest"];
export type MealItemCreateInput = Omit<RawMealItemInput, "added_oil_g"> & {
  readonly added_oil_g?: number;
};
export type MealCreateInput = Omit<
  RawMealCreate,
  "consumed_fraction" | "cooking_richness" | "input_method" | "is_fasting_day" | "shared_servings" | "items"
> & {
  readonly consumed_fraction?: RawMealCreate["consumed_fraction"];
  readonly cooking_richness?: RawMealCreate["cooking_richness"];
  readonly input_method?: RawMealCreate["input_method"];
  readonly is_fasting_day?: RawMealCreate["is_fasting_day"];
  readonly shared_servings?: RawMealCreate["shared_servings"];
  readonly items: readonly MealItemCreateInput[];
};

export interface ScheduleItem {
  readonly id: string;
  readonly schedule_date?: string;
  readonly scheduled_time: string;
  readonly activity_type: string;
  readonly title: string;
  readonly status: string;
  readonly details?: Record<string, unknown>;
  readonly updated_at?: string;
}

export interface PlannerCompleteResponse {
  readonly id: string;
  readonly activity_type: string;
  readonly title: string;
  readonly status: string;
  readonly already_completed: boolean;
  readonly xp_awarded: number;
  readonly total_xp?: number | null;
  readonly verification_tier: string;
  readonly battle_eligible: boolean;
  readonly xp_rule?: string;
  readonly updated_at: string;
}

export interface PlannerSkipResponse {
  readonly id: string;
  readonly activity_type: string;
  readonly title: string;
  readonly status: string;
  readonly updated_at: string;
}

export interface WorkoutPlanDay {
  readonly day: number;
  readonly focus: string;
  readonly exercises: readonly {
    readonly exercise_id?: string;
    readonly name: string;
    readonly sets: number;
    readonly reps: string;
    readonly rest_seconds?: number;
    readonly alternatives?: string[];
  }[];
}

export interface WorkoutPlanProposalResponse {
  readonly status: "proposal";
  readonly applied: false;
  readonly week_number?: number;
  readonly is_deload?: boolean;
  readonly readiness_adjustment?: {
    readonly band: string;
    readonly score: number;
    readonly recommendation: string;
    readonly suggested_action: string;
    readonly hint: string;
  } | null;
  readonly proposal: {
    readonly title: string;
    readonly primary_objective: string;
    readonly training_style: string;
    readonly weekly_days: number;
    readonly session_minutes: number;
    readonly is_deload?: boolean;
    readonly plan_structure: WorkoutPlanDay[];
  };
  readonly diff: {
    readonly replaces_plan_id: string | null;
    readonly replaces_plan_title: string | null;
    readonly previous_training_style: string | null;
    readonly new_training_style: string;
    readonly previous_weekly_days: number | null;
    readonly new_weekly_days: number;
    readonly cancels_today_session_ids: string[];
    readonly cancels_future_session_ids?: string[];
  };
}

export interface WorkoutPlanConfirmResponse {
  readonly status: "confirmed";
  readonly applied: true;
  readonly plan: {
    readonly id: string;
    readonly title: string;
    readonly training_style: string;
    readonly weekly_days: number;
    readonly session_minutes: number;
    readonly plan_structure: WorkoutPlanDay[];
  };
  readonly today_session_id: string;
}

export interface MicronutrientDetail {
  readonly key: string;
  readonly label: string;
  readonly category: "macros" | "lipids" | "vitamins" | "minerals" | string;
  readonly consumed: number;
  readonly target: number;
  readonly remaining: number;
  readonly unit: string;
  readonly source: string;
  readonly confidence: string;
  readonly available?: boolean;
  readonly status?: string;
  readonly intake?: number | null;
  readonly pct_of_target?: number | null;
  readonly measured_coverage_pct?: number | null;
  readonly tul_limit?: number | null;
  readonly tul_warning?: string | null;
  readonly explanation?: string;
  readonly top_contributors?: readonly NutrientContributor[];
}

export interface NutritionSummary {
  readonly date: string;
  readonly meal_count: number;
  readonly consumed: {
    readonly calories: number;
    readonly protein_g: number;
    readonly carbs_g: number;
    readonly fat_g: number;
    readonly fibre_g: number;
  };
  readonly targets: {
    readonly calories: number;
    readonly protein_g: number;
    readonly carbs_g: number;
    readonly fat_g: number;
    readonly fibre_g: number;
  };
  readonly remaining: {
    readonly calories: number;
    readonly protein_g: number;
    readonly carbs_g: number;
    readonly fat_g: number;
  };
  readonly meal_breakdown?: Record<
    string,
    {
      readonly id: string;
      readonly total_calories: number;
      readonly total_protein_g: number;
      readonly input_method: string;
      readonly is_fasting_day?: boolean;
      readonly logged_at: string;
    }[]
  >;
  readonly micronutrients_detail?: MicronutrientDetail[];
  readonly single_day_disclaimer?: string;
  readonly summary_notice?: string;
  readonly calorie_range?: { readonly min: number; readonly max: number; readonly unit?: string } | null;
  readonly no_numbers_mode?: boolean;
  readonly measured_coverage_pct?: number | null;
  readonly unmeasured_nutrients_count?: number;
  readonly has_tul_warnings?: boolean;
  readonly tul_warnings?: readonly string[];
  readonly fasting_today?: boolean;
  readonly adherence?: NutritionSummaryAdherence;
  readonly meals: {
    readonly id: string;
    readonly meal_type: string;
    readonly total_calories: number;
    readonly total_protein_g: number;
    readonly input_method?: string;
    readonly logged_at?: string;
  }[];
}

export interface HydrationToday {
  readonly date: string;
  readonly target_ml: number;
  readonly logged_ml: number;
  readonly remaining_ml: number;
  readonly basis: string;
  readonly measurement_disclaimer: string;
  readonly timeline: readonly {
    readonly id: string;
    readonly amount_ml: number;
    readonly evidence_id: string | null;
    readonly verification_label: string;
    readonly recorded_at: string;
  }[];
}

export * from "@/src/lib/api/fitnessNutritionRecognitionTypes";
