export * from "@/src/lib/api/authHealthPhase2Types";

export interface TokenPair {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly token_type: string;
  readonly user_id: string;
  readonly role: string;
}

export interface UserMe {
  readonly id: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly display_name: string;
  readonly username: string | null;
  readonly bio: string | null;
  readonly fitness_interests: string[];
  readonly highlighted_achievements: string[];
  readonly profile_theme: string;
  readonly date_of_birth?: string | null;
  readonly height_cm: number | null;
  readonly biological_sex: string | null;
  readonly country?: string;
  readonly location_city: string | null;
  readonly preferred_language?: string;
  readonly timezone?: string;
  readonly is_adult_verified?: boolean;
  readonly onboarding_stage?: number;
  readonly onboarding_completed: boolean;
  readonly no_numbers_mode?: boolean;
  readonly hide_weight_trends?: boolean;
  readonly dietary_pattern?: string | null;
  readonly modalities?: readonly string[];
  readonly onboarding_draft?: Readonly<Record<string, unknown>>;
}

export interface ConsentRecord {
  readonly consent_type: string;
  readonly policy_version: string;
  readonly granted: boolean;
  readonly required?: boolean;
  readonly granted_at?: string | null;
  readonly revoked_at?: string | null;
}

export interface HealthOverview {
  readonly formula_version: string;
  readonly latest_measurement: {
    readonly weight_kg: number | null;
    readonly height_cm: number | null;
    readonly waist_cm: number | null;
    readonly body_fat_pct?: number | null;
    readonly activity_level: string;
  } | null;
  readonly latest_metrics: {
    readonly bmi: number;
    readonly bmi_category: string;
    readonly waist_to_height_ratio: number | null;
    readonly bmr_kcal: number;
    readonly bmr_equation: string;
    readonly tdee_kcal: number;
    readonly safety_notes: string[];
    readonly source_ids?: readonly string[];
    readonly bmr_uncertainty_note?: string | null;
    readonly is_estimated?: boolean;
  } | null;
  readonly active_goal: {
    readonly id: string;
    readonly primary_objective: string;
    readonly secondary_objectives: string[];
    readonly experience_level: string;
    readonly goal_weight_kg?: number | null;
    readonly conflict_resolution_notes?: readonly string[];
  } | null;
  readonly active_targets: {
    readonly calorie_target_kcal: number;
    readonly calorie_range_min?: number | null;
    readonly calorie_range_max?: number | null;
    readonly protein_g: number;
    readonly carbs_g: number;
    readonly fat_g: number;
    readonly fibre_g: number;
    readonly hydration_ml: number;
    readonly daily_steps_target: number;
    readonly conservative_mode?: boolean;
    readonly safety_adjustments?: readonly string[];
    readonly source_ids?: readonly string[];
  } | null;
}

export interface OnboardingStageOptions {
  readonly stepKey?: string;
  readonly skipped?: boolean;
  readonly finalize?: boolean;
}

export interface OnboardingStageResponse {
  readonly user_id: string;
  readonly stage_recorded: number;
  readonly step_key: string;
  readonly skipped: boolean;
  readonly onboarding_stage: number;
  readonly onboarding_completed: boolean;
  readonly onboarding_draft: Readonly<Record<string, unknown>>;
}

export interface RecordMeasurementPayload {
  readonly weight_kg?: number | null;
  readonly height_cm?: number | null;
  readonly waist_cm?: number | null;
  readonly body_fat_pct?: number | null;
  readonly activity_level: string;
  readonly skip_reason?: string;
}

export interface CustomizeTargetsResponse {
  readonly calorie_target_kcal: number;
  readonly protein_g?: number;
  readonly carbs_g?: number;
  readonly fat_g?: number;
  readonly hydration_ml?: number;
  readonly daily_steps_target?: number;
  readonly conservative_mode?: boolean;
  readonly calorie_range_min?: number | null;
  readonly calorie_range_max?: number | null;
  readonly is_custom_override?: boolean;
  readonly target_mode?: "recommended" | "custom";
  readonly adjustment_reason?: string;
  readonly safety_adjustments: readonly string[];
}

export interface AccountCentreResponse {
  readonly account: {
    readonly user_id: string;
    readonly email: string | null;
    readonly phone: string | null;
    readonly username: string | null;
    readonly display_name: string;
    readonly created_at?: string;
  };
  readonly settings: {
    readonly default_post_visibility: string;
    readonly allow_friend_requests: boolean;
    readonly show_on_leaderboards: boolean;
    readonly units_system: string;
    readonly is_private_account: boolean;
    readonly allow_messages_from: string;
    readonly theme_preference: "system" | "dark" | "light";
    readonly two_factor_enabled: boolean;
    readonly reduced_motion: boolean;
    readonly no_numbers_mode?: boolean;
    readonly hide_weight_trends?: boolean;
  };
  readonly security: {
    readonly active_sessions_count: number;
    readonly sessions: readonly {
      readonly id: string;
      readonly created_at: string;
      readonly expires_at: string;
    }[];
  };
  readonly consents: readonly {
    readonly consent_type: string;
    readonly policy_version: string;
    readonly granted: boolean;
  }[];
}
