import type {
  ActivityLevel,
  BiologicalSex,
  CookingAvailability,
  ExperienceLevel,
  NotificationTone,
  OptionalConsentKey,
  WorkSchedule,
} from "@/src/components/onboarding/onboardingTypes";
import type { DietaryPattern, TrainingModality } from "@/src/lib/copy";

export interface LabeledOption<T extends string = string> {
  readonly id: T;
  readonly label: string;
}

export const PRIMARY_GOAL_OPTIONS: readonly LabeledOption[] = [
  { id: "general_fitness", label: "Healthy Lifestyle" },
  { id: "weight_loss", label: "Lose Weight" },
  { id: "muscle_building", label: "Build Muscle" },
  { id: "weight_gain", label: "Gain Weight" },
  { id: "calisthenics", label: "Calisthenics Skills" },
  { id: "running", label: "Running & Endurance" },
];

export const SECONDARY_GOAL_OPTIONS: readonly LabeledOption[] = [
  { id: "improve_flexibility", label: "Flexibility & Mobility" },
  { id: "develop_healthy_eating_habits", label: "Balanced Eating" },
  { id: "stress_recovery", label: "Sleep & Recovery" },
  { id: "calisthenics", label: "Bodyweight Strength" },
  { id: "running", label: "Cardio Stamina" },
];

export const EXPERIENCE_OPTIONS: readonly LabeledOption<ExperienceLevel>[] = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
];

export const MODALITY_OPTIONS: readonly TrainingModality[] = [
  "gym",
  "home",
  "calisthenics",
  "running",
  "cycling",
  "yoga",
  "walking",
  "sports",
];

export const BIOLOGICAL_SEX_OPTIONS: readonly LabeledOption<BiologicalSex>[] = [
  { id: "male", label: "Male" },
  { id: "female", label: "Female" },
  { id: "other", label: "Other" },
  { id: "prefer_not_to_say", label: "Prefer not to say" },
];

export const WORK_SCHEDULE_OPTIONS: readonly LabeledOption<WorkSchedule>[] = [
  { id: "desk_9_5", label: "9–5 Desk" },
  { id: "flexible_remote", label: "Flexible / Remote" },
  { id: "shift_work", label: "Shift Work" },
  { id: "student", label: "Student" },
  { id: "active_field", label: "Active / On Feet" },
];

export const ACTIVITY_LEVEL_OPTIONS: readonly LabeledOption<ActivityLevel>[] = [
  { id: "sedentary", label: "Mostly Seated" },
  { id: "lightly_active", label: "Light Daily Walks" },
  { id: "moderately_active", label: "3–5x / Week" },
  { id: "very_active", label: "High Volume" },
  { id: "extremely_active", label: "Physical Labor / Pro" },
];

export const EQUIPMENT_OPTIONS: readonly LabeledOption[] = [
  { id: "none", label: "Bodyweight Only" },
  { id: "yoga_mat", label: "Yoga Mat" },
  { id: "dumbbells", label: "Dumbbells" },
  { id: "resistance_bands", label: "Resistance Bands" },
  { id: "pullup_bar", label: "Pull-up Bar" },
  { id: "kettlebell", label: "Kettlebell" },
];

export const DIETARY_PATTERN_OPTIONS: readonly DietaryPattern[] = [
  "vegetarian",
  "eggitarian",
  "non_vegetarian",
  "vegan",
  "jain",
];

export const ALLERGY_OPTIONS: readonly LabeledOption[] = [
  { id: "lactose_free", label: "Dairy / Lactose-Free" },
  { id: "gluten_free", label: "Gluten-Free" },
  { id: "nut_allergy", label: "Nut Allergy" },
  { id: "soy_free", label: "Soy-Free" },
  { id: "no_onion_garlic", label: "No Onion / Garlic" },
];

export const FASTING_DAY_OPTIONS: readonly LabeledOption[] = [
  { id: "mon", label: "Mon" },
  { id: "tue", label: "Tue" },
  { id: "thu", label: "Thu" },
  { id: "fri", label: "Fri" },
  { id: "sat", label: "Sat" },
  { id: "intermittent", label: "Time-Restricted" },
];

export const CUISINE_OPTIONS: readonly LabeledOption[] = [
  { id: "indian_home", label: "Indian Home" },
  { id: "south_indian", label: "South Indian" },
  { id: "north_indian", label: "North Indian" },
  { id: "mediterranean", label: "Mediterranean" },
  { id: "asian", label: "East / SE Asian" },
  { id: "global_mix", label: "Global Mix" },
];

export const COOKING_OPTIONS: readonly LabeledOption<CookingAvailability>[] = [
  { id: "daily_fresh", label: "Cook Fresh Daily" },
  { id: "batch_prep", label: "Batch Prep" },
  { id: "minimal_15min", label: "Quick 15-Min" },
  { id: "mostly_ordered", label: "Tiffin / Ordered" },
];

export const PARQ_QUESTIONS: readonly { readonly key: string; readonly label: string }[] = [
  { key: "chest_pain", label: "Felt chest pain during activity or at rest?" },
  { key: "dizziness", label: "Lost balance from dizziness or ever fainted?" },
  { key: "bone_joint_pain", label: "Bone, joint, or back pain worsened by movement?" },
  { key: "heart_blood_pressure_meds", label: "Prescribed heart or blood pressure medication?" },
  { key: "other_physical_reason", label: "Any other reason to pause unguided exercise?" },
];

export const CONDITION_OPTIONS: readonly LabeledOption[] = [
  { id: "diabetes", label: "Diabetes / Glycemic Care" },
  { id: "hypertension", label: "High Blood Pressure" },
  { id: "pcos", label: "PCOS" },
  { id: "thyroid", label: "Thyroid" },
  { id: "kidney_disease", label: "Kidney / Renal Care" },
  { id: "asthma", label: "Asthma" },
];

export const INJURY_OPTIONS: readonly LabeledOption[] = [
  { id: "knee", label: "Knee" },
  { id: "lower_back", label: "Lower Back" },
  { id: "shoulder", label: "Shoulder" },
  { id: "ankle", label: "Ankle" },
  { id: "wrist", label: "Wrist" },
];

export const NOTIFICATION_TONE_OPTIONS: readonly LabeledOption<NotificationTone>[] = [
  { id: "gentle", label: "Gentle" },
  { id: "coach", label: "Coach" },
  { id: "hype", label: "Hype" },
  { id: "minimalist", label: "Minimalist" },
];

export const OPTIONAL_CONSENT_SPECS: readonly {
  readonly type: OptionalConsentKey;
  readonly purpose: string;
}[] = [
  {
    type: "photo_analysis",
    purpose: "Analyze meal, hydration, or workout photos privately. Never posted to Pulse without your tap.",
  },
  {
    type: "ai_personalization",
    purpose: "Allow VITA to reference your recent routines and goals for clearer guidance.",
  },
  {
    type: "sensor_health_sync",
    purpose: "Sync steps, heart rate, and sleep from Health Connect or Apple Health on demand.",
  },
  {
    type: "analytics_telemetry",
    purpose: "Share PII-scrubbed crash and speed diagnostics to keep the app reliable.",
  },
  {
    type: "marketing_updates",
    purpose: "Receive occasional product notes and community highlights. Never sold to third parties.",
  },
];
