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
  readonly height_cm: number | null;
  readonly biological_sex: string | null;
  readonly location_city: string | null;
  readonly preferred_language?: string;
  readonly timezone?: string;
  readonly onboarding_completed: boolean;
}

export interface ConsentRecord {
  readonly consent_type: string;
  readonly policy_version: string;
  readonly granted: boolean;
  readonly granted_at?: string | null;
  readonly revoked_at?: string | null;
}

export interface HealthOverview {
  readonly formula_version: string;
  readonly latest_measurement: {
    readonly weight_kg: number;
    readonly height_cm: number;
    readonly waist_cm: number | null;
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
  } | null;
  readonly active_goal: {
    readonly id: string;
    readonly primary_objective: string;
    readonly secondary_objectives: string[];
    readonly experience_level: string;
  } | null;
  readonly active_targets: {
    readonly calorie_target_kcal: number;
    readonly protein_g: number;
    readonly carbs_g: number;
    readonly fat_g: number;
    readonly fibre_g: number;
    readonly hydration_ml: number;
    readonly daily_steps_target: number;
  } | null;
}
