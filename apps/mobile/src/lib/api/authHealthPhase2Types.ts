export interface ScientificReferenceItem {
  readonly id: string;
  readonly org: string;
  readonly title: string;
  readonly source: string;
  readonly url: string;
  readonly publication_year: number;
  readonly version: string;
  readonly licence: string;
  readonly intended_population: string;
  readonly mapped_rule: string;
  readonly evidence_limitation: string;
  readonly last_verified_at: string;
  readonly reviewer: string;
  readonly review_status: string;
  readonly review_notes: string;
  readonly is_active: boolean;
}

export interface SampleDayMission {
  readonly id: string;
  readonly scheduled_time: string;
  readonly activity_type: string;
  readonly title: string;
  readonly status: string;
  readonly status_label: string;
}

export interface SampleDayFuel {
  readonly is_demo: boolean;
  readonly calories_consumed: number;
  readonly calorie_range_min: number;
  readonly calorie_range_max: number;
  readonly protein_g: number;
  readonly protein_target_g: number;
  readonly carbs_g: number;
  readonly carbs_target_g: number;
  readonly fat_g: number;
  readonly fat_target_g: number;
  readonly fibre_g: number;
  readonly fibre_target_g: number;
  readonly note: string;
}

export interface SampleDayFlow {
  readonly is_demo: boolean;
  readonly logged_ml: number;
  readonly target_ml: number;
  readonly quick_add_preview_ml: number;
  readonly eah_caution: string;
}

export interface SampleDayTrainExercise {
  readonly name: string;
  readonly sets: number;
  readonly reps: string;
}

export interface SampleDayTrain {
  readonly is_demo: boolean;
  readonly title: string;
  readonly modality: string;
  readonly duration_minutes: number;
  readonly status_label: string;
  readonly exercises: readonly SampleDayTrainExercise[];
}

export interface SampleDayPayload {
  readonly is_demo: boolean;
  readonly demo_badge: string;
  readonly momentum_pct: number;
  readonly rhythm_days: number;
  readonly rhythm_grace_days_remaining: number;
  readonly missions: readonly SampleDayMission[];
  readonly fuel: SampleDayFuel;
  readonly flow: SampleDayFlow;
  readonly train: SampleDayTrain;
  readonly non_diagnostic_notice: string;
  readonly source_ids: readonly string[];
}

export interface HealthScreeningPayload {
  readonly parq_responses?: Readonly<Record<string, boolean>>;
  readonly parq_flagged?: boolean;
  readonly conditions?: readonly string[];
  readonly medications?: readonly string[];
  readonly pregnancy_or_breastfeeding?: boolean;
  readonly injuries?: readonly string[];
  readonly ed_safeguard_flag?: boolean;
  readonly apply_no_numbers_suggestion?: boolean | null;
}

export interface HealthScreeningResponse {
  readonly user_id: string;
  readonly parq_responses: Readonly<Record<string, boolean>>;
  readonly parq_flagged: boolean;
  readonly conditions: readonly string[];
  readonly medications: readonly string[];
  readonly pregnancy_or_breastfeeding: boolean;
  readonly injuries: readonly string[];
  readonly ed_safeguard_flag: boolean;
  readonly conservative_mode: boolean;
  readonly conservative_reasons: readonly string[];
  readonly needs_clinical_review: boolean;
  readonly block_deficit: boolean;
  readonly max_deficit_kcal: number;
  readonly max_protein_per_kg: number | null;
  readonly suggest_no_numbers: boolean;
  readonly no_numbers_mode: boolean;
  readonly notices: readonly string[];
  readonly source_ids: readonly string[];
  readonly updated_at: string | null;
}

export interface TargetExplanation {
  readonly key: string;
  readonly title: string;
  readonly value: number | string | null;
  readonly unit: string;
  readonly range: readonly number[] | null;
  readonly formula: string;
  readonly inputs: Readonly<Record<string, number | string | boolean | null>>;
  readonly assumptions: readonly string[];
  readonly source_ids: readonly string[];
  readonly confidence: string;
  readonly conservative_adjustments: readonly string[];
  readonly limitations: readonly string[];
  readonly formula_version: string;
}

export interface AuraPlanTarget {
  readonly id?: string;
  readonly formula_version: string;
  readonly engine_version: string;
  readonly calorie_target_kcal?: number | null;
  readonly calorie_range_min?: number | null;
  readonly calorie_range_max?: number | null;
  readonly protein_g?: number | null;
  readonly carbs_g?: number | null;
  readonly fat_g?: number | null;
  readonly fibre_g?: number | null;
  readonly hydration_ml: number;
  readonly daily_steps_target: number;
  readonly safety_adjustments: readonly string[];
  readonly source_ids: readonly string[];
  readonly conservative_mode: boolean;
  readonly is_custom_override?: boolean;
  readonly target_mode?: "recommended" | "custom";
}

export interface AuraPlanMetrics {
  readonly id: string;
  readonly formula_version: string;
  readonly bmi: number;
  readonly bmi_category: string;
  readonly waist_to_height_ratio: number | null;
  readonly bmr_kcal: number;
  readonly bmr_equation: string;
  readonly tdee_kcal: number;
  readonly activity_factor: number;
  readonly safety_notes: readonly string[];
  readonly source_ids: readonly string[];
  readonly bmr_uncertainty_note: string | null;
  readonly is_estimated: boolean;
}

export interface AuraPlanResponse {
  readonly formula_version: string;
  readonly engine_version: string;
  readonly is_custom_override?: boolean;
  readonly target_mode?: "recommended" | "custom";
  readonly active_target: AuraPlanTarget | null;
  readonly calorie_range: { readonly min: number; readonly max: number; readonly unit: string } | null;
  readonly metrics: AuraPlanMetrics | null;
  readonly bmr_uncertainty_note: string | null;
  readonly conservative_mode: boolean;
  readonly conservative_reasons: readonly string[];
  readonly conservative_notices: readonly string[];
  readonly needs_clinical_review: boolean;
  readonly no_numbers_mode: boolean;
  readonly hide_weight_trends: boolean;
  readonly is_qualitative_baseline: boolean;
  readonly explanations: Readonly<Record<string, TargetExplanation>>;
  readonly screening: HealthScreeningResponse;
  readonly references: readonly ScientificReferenceItem[];
  readonly non_diagnostic_notice: string;
}

export type FirstWinChoice = "log_water" | "mobility_starter";

export interface FirstWinResponse {
  readonly awarded: boolean;
  readonly reason?: string | null;
  readonly choice: FirstWinChoice;
  readonly xp_awarded: number;
  readonly total_xp: number;
  readonly level: number;
  readonly title: string;
  readonly verification_tier: string;
  readonly hydration_logged_ml: number;
  readonly onboarding_completed: boolean;
  readonly message: string;
}
