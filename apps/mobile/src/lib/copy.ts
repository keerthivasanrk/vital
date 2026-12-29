import {
  ACTIVITY_LABELS,
  BEVERAGE_TYPE_LABELS,
  CONFIDENCE_LABELS,
  COOKING_RICHNESS_LABELS,
  DIFFICULTY_LABELS,
  EVIDENCE_STATUS_LABELS,
  EXERCISE_CATEGORY_LABELS,
  FASTING_MODE_LABELS,
  FOOD_MODERATION_STATUS_LABELS,
  FOOD_REPORT_STATUS_LABELS,
  FOOD_UNIT_LABELS,
  INBOX_MESSAGE_TYPE_LABELS,
  LEADERBOARD_CATEGORY_LABELS,
  MEAL_INPUT_METHOD_LABELS,
  MEAL_TYPE_LABELS,
  MISSION_STATUS_LABELS,
  MUSCLE_VOLUME_STATUS_LABELS,
  NUTRIENT_STATUS_LABELS,
  PERSONAL_RECORD_TYPE_LABELS,
  POST_TYPE_LABELS,
  PREVIEW_STATUS_LABELS,
  PROVIDER_MODE_LABELS,
  READINESS_BAND_LABELS,
  RECOVERY_CATEGORY_LABELS,
  REMINDER_SKIP_REASON_LABELS,
  SAFETY_CATEGORY_LABELS,
  SKILL_TREE_CHAIN_LABELS,
  SUBSCRIPTION_PLAN_LABELS,
  SUPPLEMENT_ENTRY_KIND_LABELS,
  TARGET_MODE_LABELS,
  THEME_MODE_LABELS,
  TRAINING_STYLE_LABELS,
  UTENSIL_PRESET_LABELS,
  VISIBILITY_LABELS,
  VITA_LANGUAGE_LABELS,
  VITA_TONE_LABELS,
  WORKOUT_MODALITY_LABELS,
  WORKOUT_STATUS_LABELS,
  EQUIPMENT_LABELS,
} from "@/src/lib/copyLabels";

export type {
  ActivityType,
  BeverageTypeLabel,
  CookingRichness,
  EvidenceStatus,
  ExerciseCategory,
  ExerciseDifficulty,
  FastingMode,
  FoodModerationStatus,
  FoodReportStatus,
  FoodUnit,
  InboxMessageType,
  LeaderboardCategory,
  MealInputMethod,
  MealType,
  MissionStatus,
  NutrientConfidence,
  NutrientStatus,
  PersonalRecordTypeLabel,
  PostType,
  PostVisibility,
  PreviewStatusLabel,
  ProviderModeLabel,
  ReadinessBandLabel,
  RecoveryCategoryLabel,
  ReminderSkipReasonLabel,
  SafetyCategoryLabel,
  SubscriptionPlan,
  SupplementEntryKind,
  TargetModeLabel,
  ThemeLabelMode,
  TrainingStyle,
  UtensilPreset,
  VitaLanguageLabel,
  VitaToneLabel,
  WorkoutModalityLabel,
  WorkoutStatus,
} from "@/src/lib/copyLabels";

export type DietaryPattern = "vegetarian" | "eggitarian" | "non_vegetarian" | "vegan" | "jain";
export type TrainingModality =
  | "gym"
  | "home"
  | "calisthenics"
  | "running"
  | "cycling"
  | "yoga"
  | "walking"
  | "mobility"
  | "sports";
export type ReferenceReviewStatus = "pending_clinical_signoff" | "approved";
export type ConsentType =
  | "health_data_processing"
  | "photo_analysis"
  | "ai_personalization"
  | "sensor_health_sync"
  | "analytics_telemetry"
  | "marketing_updates"
  | "coach_data_sharing";

const DIETARY_PATTERN_LABELS: Readonly<Record<DietaryPattern, string>> = {
  vegetarian: "Vegetarian",
  eggitarian: "Eggitarian",
  non_vegetarian: "Non-Vegetarian",
  vegan: "Vegan",
  jain: "Jain",
};

const MODALITY_LABELS: Readonly<Record<TrainingModality, string>> = {
  gym: "Gym",
  home: "Home",
  calisthenics: "Calisthenics",
  running: "Running",
  cycling: "Cycling",
  yoga: "Yoga",
  walking: "Walking",
  mobility: "Mobility",
  sports: "Sports",
};

const REVIEW_STATUS_LABELS: Readonly<Record<ReferenceReviewStatus, string>> = {
  pending_clinical_signoff: "Pending Clinical Review",
  approved: "Clinician Reviewed",
};

const CONSENT_LABELS: Readonly<Record<ConsentType, string>> = {
  health_data_processing: "Health Data Processing (DPDP)",
  photo_analysis: "Camera & Photo Verification",
  ai_personalization: "VITA AI Personalization",
  sensor_health_sync: "Health Connect / Sensor Sync",
  analytics_telemetry: "Privacy-Safe Diagnostics",
  marketing_updates: "Product & Community Updates",
  coach_data_sharing: "Coach Data Sharing (Coach Pass)",
};

function humanizeFallback(raw: string): string {
  const cleaned = raw.trim().replace(/[_-]+/g, " ");
  if (!cleaned) return "";
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function createEnumFormatter<T extends string>(
  labels: Readonly<Record<T, string>>,
  aliases?: Readonly<Record<string, string>>
): (value: T | string) => string {
  const entries: [string, string][] = [];
  for (const [k, v] of Object.entries(labels)) {
    if (typeof v === "string") {
      entries.push([k, v]);
    }
  }
  if (aliases) {
    for (const [k, v] of Object.entries(aliases)) {
      entries.push([k, v]);
    }
  }
  const map = new Map<string, string>(entries);
  return (value: T | string): string => {
    const normalized = value.trim();
    return map.get(normalized) ?? map.get(normalized.toLowerCase()) ?? humanizeFallback(value);
  };
}

export const formatEvidenceStatus = createEnumFormatter(EVIDENCE_STATUS_LABELS);
export const formatMissionStatus = createEnumFormatter(MISSION_STATUS_LABELS, {
  pending: "Upcoming",
  completed: "Done",
});
export const formatWorkoutStatus = createEnumFormatter(WORKOUT_STATUS_LABELS);
export const formatCookingRichness = createEnumFormatter(COOKING_RICHNESS_LABELS);
export const formatMealType = createEnumFormatter(MEAL_TYPE_LABELS);
export const formatLeaderboardCategory = createEnumFormatter(LEADERBOARD_CATEGORY_LABELS);
export const formatInboxMessageType = createEnumFormatter(INBOX_MESSAGE_TYPE_LABELS);
export const formatSubscriptionPlan = createEnumFormatter(SUBSCRIPTION_PLAN_LABELS);
export const formatTrainingStyle = createEnumFormatter(TRAINING_STYLE_LABELS, WORKOUT_MODALITY_LABELS);
export const formatWorkoutModality = createEnumFormatter(WORKOUT_MODALITY_LABELS, TRAINING_STYLE_LABELS);
export const formatBeverageType = createEnumFormatter(BEVERAGE_TYPE_LABELS);
export const formatReadinessBand = createEnumFormatter(READINESS_BAND_LABELS);
export const formatPersonalRecordType = createEnumFormatter(PERSONAL_RECORD_TYPE_LABELS);
export const formatRecoveryCategory = createEnumFormatter(RECOVERY_CATEGORY_LABELS);
export const formatReminderSkipReason = createEnumFormatter(REMINDER_SKIP_REASON_LABELS);
export const formatDifficulty = createEnumFormatter(DIFFICULTY_LABELS);
export const formatExerciseCategory = createEnumFormatter(EXERCISE_CATEGORY_LABELS);
export const formatActivityType = createEnumFormatter(ACTIVITY_LABELS);
export const formatUtensilPreset = createEnumFormatter(UTENSIL_PRESET_LABELS, {
  cup: "Cup",
  tbsp: "Tablespoon (tbsp)",
  tsp: "Teaspoon (tsp)",
  glass: "Glass",
  roti: "Roti",
  piece: "Piece",
  grams: "Grams (g)",
  standard_plate_portion: "Standard Plate Portion",
});
export const formatFoodUnit = createEnumFormatter(FOOD_UNIT_LABELS, {
  standard_plate_portion: "Standard Plate Portion",
  serving: "Serving",
});
export const formatFastingMode = createEnumFormatter(FASTING_MODE_LABELS, {
  navratri: "Navratri Fast",
  ramadan: "Ramadan Fast",
  ekadashi: "Ekadashi Fast",
  intermittent: "Intermittent Fasting",
});
export const formatSupplementEntryKind = createEnumFormatter(SUPPLEMENT_ENTRY_KIND_LABELS);
export const formatNutrientStatus = createEnumFormatter(NUTRIENT_STATUS_LABELS);
export const formatFoodModerationStatus = createEnumFormatter(FOOD_MODERATION_STATUS_LABELS);
export const formatFoodReportStatus = createEnumFormatter(FOOD_REPORT_STATUS_LABELS);
export const formatTargetMode = createEnumFormatter(TARGET_MODE_LABELS);
export const formatMealInputMethod = createEnumFormatter(MEAL_INPUT_METHOD_LABELS);
export const formatPostType = createEnumFormatter(POST_TYPE_LABELS);
export const formatVisibility = createEnumFormatter(VISIBILITY_LABELS);
export const formatThemeMode = createEnumFormatter(THEME_MODE_LABELS);
export const formatNutrientConfidence = createEnumFormatter(CONFIDENCE_LABELS);
export const formatDietaryPattern = createEnumFormatter(DIETARY_PATTERN_LABELS);
export const formatModality = createEnumFormatter(MODALITY_LABELS);
export const formatReviewStatus = createEnumFormatter(REVIEW_STATUS_LABELS);
export const formatConsentLabel = createEnumFormatter(CONSENT_LABELS);
export const formatSkillTreeChain = createEnumFormatter(SKILL_TREE_CHAIN_LABELS);
export const formatEquipmentLabel = createEnumFormatter(EQUIPMENT_LABELS);
export const formatMuscleVolumeStatus = createEnumFormatter(MUSCLE_VOLUME_STATUS_LABELS);
export const formatVitaTone = createEnumFormatter(VITA_TONE_LABELS, {
  direct: "Coach",
  quiet: "Minimalist",
});
export const formatVitaLanguage = createEnumFormatter(VITA_LANGUAGE_LABELS);
export const formatSafetyCategory = createEnumFormatter(SAFETY_CATEGORY_LABELS);
export const formatPreviewStatus = createEnumFormatter(PREVIEW_STATUS_LABELS);
export const formatProviderMode = createEnumFormatter(PROVIDER_MODE_LABELS);
export * from "@/src/lib/copyLabelsPhase6";
export * from "@/src/lib/copyLabelsPhase7";
export * from "@/src/lib/copyLabelsPhase8";
export * from "@/src/lib/copyLabelsPhase9";
