import type {
  AuraPlanResponse,
  CleanPlateStatus,
  MealPlanResponse,
  MicronutrientDetail,
  NutritionSummary,
  SupplementFastingListResponse,
} from "@/src/lib/api";

export const SAMPLE_NUTRIENTS_DETAIL: readonly MicronutrientDetail[] = [
  {
    key: "energy_kcal",
    label: "Energy",
    category: "macros",
    consumed: 1420,
    target: 2000,
    remaining: 580,
    unit: "kcal",
    source: "ICMR-NIN 2024 / USDA",
    confidence: "estimated_from_logged_meals",
    available: true,
    status: "low",
    intake: 1420,
    pct_of_target: 71,
    measured_coverage_pct: 100,
    tul_limit: null,
    tul_warning: null,
    top_contributors: [
      { display_name: "Dal Tadka", amount: 520, unit: "kcal", share_pct: 36.6 },
    ],
  },
  {
    key: "omega3_g",
    label: "Omega-3 Fatty Acids",
    category: "lipids",
    consumed: 0,
    target: 1.6,
    remaining: 1.6,
    unit: "g",
    source: "ICMR-NIN 2024 / USDA",
    confidence: "not_available",
    available: false,
    status: "not_available",
    intake: null,
    pct_of_target: null,
    measured_coverage_pct: 0,
    tul_limit: null,
    tul_warning: null,
    explanation: "Not available in logged foods — unmeasured nutrients are never shown as zero.",
    top_contributors: [],
  },
  {
    key: "iron_mg",
    label: "Iron",
    category: "minerals",
    consumed: 48,
    target: 19,
    remaining: 0,
    unit: "mg",
    source: "ICMR-NIN 2024 / USDA",
    confidence: "estimated_from_logged_meals",
    available: true,
    status: "above_ul",
    intake: 48,
    pct_of_target: 252.6,
    measured_coverage_pct: 85,
    tul_limit: 45,
    tul_warning: "Exceeds daily upper limit (45 mg); review fortified foods or supplements.",
    top_contributors: [
      { display_name: "Spinach Dal", amount: 18, unit: "mg", share_pct: 37.5 },
      { display_name: "Iron Supplement", amount: 30, unit: "mg", share_pct: 62.5 },
    ],
  },
  {
    key: "vitamin_c_mg",
    label: "Vitamin C",
    category: "vitamins",
    consumed: 72,
    target: 80,
    remaining: 8,
    unit: "mg",
    source: "ICMR-NIN 2024 / USDA",
    confidence: "estimated_from_logged_meals",
    available: true,
    status: "on_track",
    intake: 72,
    pct_of_target: 90,
    measured_coverage_pct: 100,
    tul_limit: 2000,
    tul_warning: null,
    top_contributors: [
      { display_name: "Guava Bowl", amount: 72, unit: "mg", share_pct: 100 },
    ],
  },
];

export function makeNutrientSummary(noNumbers = false): NutritionSummary {
  return {
    date: "2026-12-25",
    meal_count: 2,
    consumed: { calories: 1420, protein_g: 68, carbs_g: 170, fat_g: 42, fibre_g: 22 },
    targets: { calories: 2000, protein_g: 120, carbs_g: 220, fat_g: 65, fibre_g: 30 },
    remaining: { calories: 580, protein_g: 52, carbs_g: 50, fat_g: 23 },
    calorie_range: noNumbers ? null : { min: 1850, max: 2150, unit: "kcal/day" },
    no_numbers_mode: noNumbers,
    measured_coverage_pct: 75,
    unmeasured_nutrients_count: 6,
    has_tul_warnings: true,
    tul_warnings: ["Iron: Exceeds daily upper limit (45 mg)."],
    summary_notice: "Best-fit estimate for today — unmeasured nutrients are shown as not available, never zero.",
    single_day_disclaimer:
      "Single-day food logs show estimated intake vs reference guidelines and do not diagnose nutrient deficiencies.",
    micronutrients_detail: [...SAMPLE_NUTRIENTS_DETAIL],
    meals: [],
  };
}

export function makePlanAuraResponse(noNumbers = false): AuraPlanResponse {
  return {
    formula_version: "vital-health-v2.0.0",
    engine_version: "vital-health-v2.0.0",
    is_custom_override: false,
    target_mode: "recommended",
    active_target: null,
    calorie_range: noNumbers ? null : { min: 1850, max: 2150, unit: "kcal/day" },
    metrics: null,
    bmr_uncertainty_note: null,
    conservative_mode: false,
    conservative_reasons: [],
    conservative_notices: [],
    needs_clinical_review: false,
    no_numbers_mode: noNumbers,
    hide_weight_trends: false,
    is_qualitative_baseline: noNumbers,
    explanations: {},
    references: [],
    non_diagnostic_notice: "Wellness only.",
    screening: {
      user_id: "u-1", parq_responses: {}, parq_flagged: false, conditions: [],
      medications: [], pregnancy_or_breastfeeding: false, injuries: [],
      ed_safeguard_flag: false, conservative_mode: false, conservative_reasons: [],
      needs_clinical_review: false, block_deficit: false, max_deficit_kcal: 500,
      max_protein_per_kg: null, suggest_no_numbers: false, no_numbers_mode: noNumbers,
      notices: [], source_ids: [], updated_at: null,
    },
  };
}

export const SAMPLE_MEAL_PLAN: MealPlanResponse = {
  id: "mp-1",
  week_start_date: "2026-12-21",
  dietary_pattern: "vegetarian",
  budget_inr_per_day: 250,
  max_prep_minutes: 25,
  total_estimated_cost_inr: 1320,
  created_at: "2026-12-25T05:00:00Z",
  items: [
    {
      id: "mpi-1", day_index: 0, slot: "breakfast", title: "Poha with Peanuts",
      food_id: "food-poha", recipe_id: null, calories: 340, protein_g: 10, carbs_g: 56, fat_g: 9,
      prep_minutes: 15, estimated_cost_inr: 45, swapped_from: null,
    },
    {
      id: "mpi-2", day_index: 0, slot: "lunch", title: "Dal Tadka + Roti",
      food_id: "food-dal", recipe_id: null, calories: 480, protein_g: 21, carbs_g: 68, fat_g: 12,
      prep_minutes: 20, estimated_cost_inr: 70, swapped_from: "Rajma Chawal",
    },
    {
      id: "mpi-3", day_index: 0, slot: "dinner", title: "Paneer Bhurji",
      food_id: "food-paneer", recipe_id: null, calories: 420, protein_g: 26, carbs_g: 14, fat_g: 28,
      prep_minutes: 20, estimated_cost_inr: 95, swapped_from: null,
    },
    {
      id: "mpi-4", day_index: 1, slot: "breakfast", title: "Idli Sambar",
      food_id: "food-idli", recipe_id: null, calories: 320, protein_g: 11, carbs_g: 58, fat_g: 5,
      prep_minutes: 15, estimated_cost_inr: 50, swapped_from: null,
    },
  ],
  shopping_list: {
    "Grains & Dals": [
      { item_name: "Toor Dal", total_servings: 4, estimated_cost_inr: 120, days: [0, 3] },
    ],
    "Dairy & Protein": [
      { item_name: "Paneer", total_servings: 3, estimated_cost_inr: 210, days: [0, 2] },
    ],
    Produce: [
      { item_name: "Spinach", total_servings: 5, estimated_cost_inr: 75, days: [1, 4] },
    ],
    "Pantry & Fats": [
      { item_name: "Mustard Oil", total_servings: 7, estimated_cost_inr: 90, days: [0, 1] },
    ],
  },
};

export const SAMPLE_CLEAN_PLATE: CleanPlateStatus = {
  challenge_code: "clean_plate_30",
  today: "2026-12-25",
  completed_days: 9,
  target_days: 30,
  progress_pct: 30,
  logged_today: false,
  grace_message: "Steady rhythm—missed days never reset your completed days.",
  recent_logs: [],
};

export const EMPTY_SUPP_FASTING: SupplementFastingListResponse = {
  items: [],
  fasting_today: false,
  has_tul_warnings: false,
};
