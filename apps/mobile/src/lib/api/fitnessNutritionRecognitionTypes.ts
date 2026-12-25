export interface FoodItem {
  readonly id: string;
  readonly canonical_name: string;
  readonly category: string;
  readonly default_serving_g: number;
  readonly calories_per_100g: number;
  readonly protein_g_per_100g: number;
  readonly carbs_g_per_100g?: number;
  readonly fat_g_per_100g?: number;
  readonly fibre_g_per_100g?: number;
  readonly is_indian_dish?: boolean;
  readonly nutrient_basis?: string;
  readonly density_g_per_ml?: number;
  readonly dietary_tags?: readonly string[];
  readonly allergens?: readonly string[];
  readonly serving_options?: Readonly<Record<string, number>>;
  readonly aliases?: readonly string[];
  readonly source_code?: string;
  readonly source_attribution?: string | null;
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
  readonly mode?: string;
  readonly mode_badge?: string;
  readonly manual_confirm_required?: boolean;
  readonly photo_retained?: boolean;
  readonly transient_disposed?: boolean;
  readonly is_estimated?: boolean;
  readonly is_demo?: boolean;
  readonly provider_name?: string;
  readonly demo_notice?: string | null;
  readonly guidance?: string | null;
  readonly cooking_richness?: string;
  readonly items?: FoodRecognitionCandidate[];
  readonly candidates: FoodRecognitionCandidate[];
  readonly requires_user_confirmation?: boolean;
}
