import type { components } from "@/src/lib/api-generated";

type OpenApiSchemas = components["schemas"];
export type WorkoutGenerateInput = OpenApiSchemas["WorkoutGenerateRequest"];
export type WorkoutSessionUpdateInput = OpenApiSchemas["WorkoutSessionUpdateRequest"];
export type FoodRecognitionInput = OpenApiSchemas["FoodRecognitionRequest"];
export type MealCreateInput = OpenApiSchemas["MealCreateRequest"];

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
  readonly proposal: {
    readonly title: string;
    readonly primary_objective: string;
    readonly training_style: string;
    readonly weekly_days: number;
    readonly session_minutes: number;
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
  readonly category: "vitamins" | "minerals";
  readonly consumed: number;
  readonly target: number;
  readonly remaining: number;
  readonly unit: string;
  readonly source: string;
  readonly confidence: string;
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
      readonly logged_at: string;
    }[]
  >;
  readonly micronutrients_detail?: MicronutrientDetail[];
  readonly single_day_disclaimer?: string;
  readonly meals: {
    readonly id: string;
    readonly meal_type: string;
    readonly total_calories: number;
    readonly total_protein_g: number;
  }[];
}

export interface HydrationToday {
  readonly date: string;
  readonly target_ml: number;
  readonly logged_ml: number;
  readonly remaining_ml: number;
  readonly basis: string;
  readonly measurement_disclaimer: string;
  readonly timeline: {
    readonly id: string;
    readonly amount_ml: number;
    readonly evidence_id: string | null;
    readonly verification_label: string;
    readonly recorded_at: string;
  }[];
}

export interface FoodItem {
  readonly id: string;
  readonly canonical_name: string;
  readonly category: string;
  readonly default_serving_g: number;
  readonly calories_per_100g: number;
  readonly protein_g_per_100g: number;
  readonly carbs_g_per_100g?: number;
  readonly fat_g_per_100g?: number;
}

export interface FoodRecognitionCandidate {
  readonly region_id?: number;
  readonly food_id: string;
  readonly canonical_name: string;
  readonly estimated_quantity_g: number;
  readonly confidence_low_g: number;
  readonly confidence_high_g: number;
  readonly confidence?: number;
  readonly calories: number;
  readonly protein_g: number;
  readonly carbs_g: number;
  readonly fat_g: number;
  readonly detected_label: string;
  readonly personalized_from_history?: boolean;
  readonly is_demo?: boolean;
  readonly provider_name?: string;
}

export interface FoodRecognitionResponse {
  readonly evidence_id?: string | null;
  readonly status?: "ok" | "no_food_detected";
  readonly is_demo?: boolean;
  readonly provider_name?: string;
  readonly demo_notice?: string | null;
  readonly guidance?: string | null;
  readonly cooking_richness?: string;
  readonly items?: FoodRecognitionCandidate[];
  readonly candidates: FoodRecognitionCandidate[];
  readonly requires_user_confirmation?: boolean;
}
