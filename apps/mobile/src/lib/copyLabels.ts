import {
  WORKOUT_MODALITY_LABELS,
  type WorkoutModalityLabel,
} from "@/src/lib/copyLabelsPhase4";

export type EvidenceStatus = "evidence_accepted" | "review_required" | "rejected";
export type MissionStatus = "upcoming" | "due" | "overdue" | "skipped" | "adapted" | "done";
export type WorkoutStatus =
  | "scheduled"
  | "planned"
  | "in_progress"
  | "completed"
  | "rescheduled"
  | "skipped"
  | "cancelled";
export type CookingRichness = "home_light" | "standard" | "restaurant_rich";
export type MealType = "breakfast" | "lunch" | "snack" | "dinner" | "other";
export type LeaderboardCategory = "consistency" | "walking" | "calisthenics" | "nutrition";
export type InboxMessageType =
  | "text"
  | "shared_workout"
  | "shared_meal"
  | "shared_post"
  | "shared_challenge"
  | "shared_achievement";
export type SubscriptionPlan = "free" | "plus" | "pro" | "plus_annual";
export type TrainingStyle =
  | "gym"
  | "calisthenics"
  | "home"
  | "cardio"
  | "yoga"
  | "general_fitness";
export type ExerciseDifficulty = "beginner" | "intermediate" | "advanced";
export type ExerciseCategory =
  | TrainingStyle
  | WorkoutModalityLabel
  | "training"
  | "mobility"
  | "strength"
  | "core"
  | "upper_body"
  | "lower_body"
  | "full_body";
export type ActivityType =
  | "wake_up"
  | "hydration"
  | "movement"
  | "meal"
  | "workout"
  | "recovery"
  | "sleep_prep"
  | "walking"
  | "running"
  | "cycling"
  | "yoga"
  | "sleep"
  | "cooking"
  | "gym"
  | "home_workout"
  | "calisthenics"
  | "drinking_water"
  | "eating_breakfast"
  | "eating_lunch"
  | "eating_snack"
  | "eating_dinner"
  | "eating_other";
export type UtensilPreset = "small_katori" | "medium_bowl" | "large_bowl";
export type PostType =
  | "flex"
  | "workout"
  | "meal"
  | "milestone"
  | "transformation"
  | "progress_photo"
  | "clip"
  | "general";
export type PostVisibility = "friends" | "public" | "private";
export type ThemeLabelMode = "system" | "dark" | "light";
export type NutrientConfidence = "direct_match" | "estimated" | "reference_derived";

export const EVIDENCE_STATUS_LABELS: Readonly<Record<EvidenceStatus, string>> = {
  evidence_accepted: "Verified",
  review_required: "Needs Review",
  rejected: "Not Accepted",
};

export const MISSION_STATUS_LABELS: Readonly<Record<MissionStatus, string>> = {
  upcoming: "Upcoming",
  due: "Due now",
  overdue: "Still open",
  skipped: "Skipped",
  adapted: "Adapted",
  done: "Done",
};

export const WORKOUT_STATUS_LABELS: Readonly<Record<WorkoutStatus, string>> = {
  scheduled: "Scheduled",
  planned: "Planned",
  in_progress: "In Progress",
  completed: "Completed",
  rescheduled: "Rescheduled",
  skipped: "Skipped",
  cancelled: "Cancelled",
};

export const COOKING_RICHNESS_LABELS: Readonly<Record<CookingRichness, string>> = {
  home_light: "Home Light",
  standard: "Standard",
  restaurant_rich: "Restaurant Rich",
};

export const MEAL_TYPE_LABELS: Readonly<Record<MealType, string>> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snack: "Snack",
  dinner: "Dinner",
  other: "Other Meal",
};

export const LEADERBOARD_CATEGORY_LABELS: Readonly<Record<LeaderboardCategory, string>> = {
  consistency: "Consistency",
  walking: "Walking",
  calisthenics: "Calisthenics",
  nutrition: "Nutrition",
};

export const INBOX_MESSAGE_TYPE_LABELS: Readonly<Record<InboxMessageType, string>> = {
  text: "Message",
  shared_workout: "Shared Workout",
  shared_meal: "Shared Meal",
  shared_post: "Shared Post",
  shared_challenge: "Challenge Invite",
  shared_achievement: "Milestone Card",
};

export const SUBSCRIPTION_PLAN_LABELS: Readonly<Record<SubscriptionPlan, string>> = {
  free: "Free",
  plus: "Plus",
  pro: "Pro",
  plus_annual: "Plus Annual",
};

export const TRAINING_STYLE_LABELS: Readonly<Record<TrainingStyle, string>> = {
  gym: "Gym",
  calisthenics: "Calisthenics",
  home: "Home",
  cardio: "Cardio",
  yoga: "Yoga",
  general_fitness: "General Fitness",
};

export const DIFFICULTY_LABELS: Readonly<Record<ExerciseDifficulty, string>> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

export const EXERCISE_CATEGORY_LABELS: Readonly<Record<ExerciseCategory, string>> = {
  ...TRAINING_STYLE_LABELS,
  ...WORKOUT_MODALITY_LABELS,
  training: "Training",
  mobility: "Mobility",
  strength: "Strength",
  core: "Core",
  upper_body: "Upper Body",
  lower_body: "Lower Body",
  full_body: "Full Body",
};

export const ACTIVITY_LABELS: Readonly<Record<ActivityType, string>> = {
  wake_up: "Morning Check-in",
  hydration: "Hydration",
  movement: "Movement",
  meal: "Meal",
  workout: "Workout",
  recovery: "Recovery",
  sleep_prep: "Sleep Wind-Down",
  walking: "Walking",
  running: "Running",
  cycling: "Cycling",
  yoga: "Yoga",
  sleep: "Sleep",
  cooking: "Cooking",
  gym: "Gym Workout",
  home_workout: "Home Workout",
  calisthenics: "Calisthenics",
  drinking_water: "Hydration",
  eating_breakfast: "Breakfast",
  eating_lunch: "Lunch",
  eating_snack: "Snack",
  eating_dinner: "Dinner",
  eating_other: "Meal",
};

export const UTENSIL_PRESET_LABELS: Readonly<Record<UtensilPreset, string>> = {
  small_katori: "Small Katori",
  medium_bowl: "Medium Bowl",
  large_bowl: "Large Bowl",
};

export const POST_TYPE_LABELS: Readonly<Record<PostType, string>> = {
  flex: "Flex Card",
  workout: "Workout",
  meal: "Meal",
  milestone: "Milestone",
  transformation: "Progress",
  progress_photo: "Progress Photo",
  clip: "Clip",
  general: "Update",
};

export const VISIBILITY_LABELS: Readonly<Record<PostVisibility, string>> = {
  friends: "Chasers",
  public: "Public",
  private: "Only You",
};

export const THEME_MODE_LABELS: Readonly<Record<ThemeLabelMode, string>> = {
  system: "System",
  dark: "Dark",
  light: "Light",
};

export * from "@/src/lib/copyLabelsPhase3";
export * from "@/src/lib/copyLabelsPhase4";
export * from "@/src/lib/copyLabelsPhase5";

export const CONFIDENCE_LABELS: Readonly<Record<NutrientConfidence, string>> = {
  direct_match: "Direct Match",
  estimated: "Estimated",
  reference_derived: "Reference Derived",
};
