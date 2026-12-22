import type { DietaryPattern, TrainingModality } from "@/src/lib/copy";

export type OnboardingStepNumber = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export const TOTAL_ONBOARDING_STEPS = 13;

export type UnitSystem = "metric" | "imperial";
export type BiologicalSex = "male" | "female" | "other" | "prefer_not_to_say";
export type ExperienceLevel = "beginner" | "intermediate" | "advanced";
export type ActivityLevel =
  | "sedentary"
  | "lightly_active"
  | "moderately_active"
  | "very_active"
  | "extremely_active";
export type WorkSchedule = "desk_9_5" | "flexible_remote" | "shift_work" | "student" | "active_field";
export type CookingAvailability = "daily_fresh" | "batch_prep" | "minimal_15min" | "mostly_ordered";
export type NotificationTone = "gentle" | "coach" | "hype" | "minimalist";
export type OptionalConsentKey =
  | "photo_analysis"
  | "ai_personalization"
  | "sensor_health_sync"
  | "analytics_telemetry"
  | "marketing_updates";

export interface GoalDraft {
  readonly primaryObjective: string;
  readonly secondaryObjectives: readonly string[];
  readonly experienceLevel: ExperienceLevel;
}

export interface BodyDraft {
  readonly unitSystem: UnitSystem;
  readonly biologicalSex: BiologicalSex;
  readonly preferNotToSay: boolean;
  readonly hideWeightTrends: boolean;
  readonly heightCm: string;
  readonly weightKg: string;
  readonly waistCm: string;
  readonly heightFt: string;
  readonly heightIn: string;
  readonly weightLbs: string;
  readonly waistIn: string;
  readonly bodyFatPct: string;
}

export interface LifestyleDraft {
  readonly workSchedule: WorkSchedule;
  readonly activityLevel: ActivityLevel;
  readonly wakeTime: string;
  readonly sleepTime: string;
  readonly weeklyDays: number;
  readonly workoutMinutes: number;
  readonly homeEquipment: readonly string[];
}

export interface FoodDraft {
  readonly dietaryPattern: DietaryPattern;
  readonly restrictions: readonly string[];
  readonly fastingDays: readonly string[];
  readonly cuisines: readonly string[];
  readonly cookingAvailability: CookingAvailability;
  readonly mealsPerDay: number;
}

export interface ScreeningDraft {
  readonly parqResponses: Readonly<Record<string, boolean>>;
  readonly conditions: readonly string[];
  readonly pregnancyOrBreastfeeding: boolean;
  readonly injuries: readonly string[];
  readonly edSafeguardFlag: boolean;
  readonly noNumbersMode: boolean;
}

export interface RemindersDraft {
  readonly notificationTone: NotificationTone;
  readonly dailyReminderCap: number;
  readonly quietHoursStart: string;
  readonly quietHoursEnd: string;
  readonly workoutReminders: boolean;
  readonly mealReminders: boolean;
  readonly hydrationReminders: boolean;
  readonly socialNotifications: boolean;
}

export type ConsentsDraft = Readonly<Record<OptionalConsentKey, boolean>>;

export interface PermissionsDraft {
  readonly cameraPrePromptAck: boolean;
  readonly notificationsPrePromptAck: boolean;
  readonly healthSyncPrePromptAck: boolean;
}

export interface OnboardingFormState {
  readonly goal: GoalDraft;
  readonly modalities: readonly TrainingModality[];
  readonly body: BodyDraft;
  readonly lifestyle: LifestyleDraft;
  readonly food: FoodDraft;
  readonly screening: ScreeningDraft;
  readonly reminders: RemindersDraft;
  readonly consents: ConsentsDraft;
  readonly permissions: PermissionsDraft;
}

export const ALL_FALSE_CONSENTS: ConsentsDraft = {
  photo_analysis: false,
  ai_personalization: false,
  sensor_health_sync: false,
  analytics_telemetry: false,
  marketing_updates: false,
};

export const INITIAL_ONBOARDING_STATE: OnboardingFormState = {
  goal: {
    primaryObjective: "general_fitness",
    secondaryObjectives: [],
    experienceLevel: "beginner",
  },
  modalities: ["home", "walking"],
  body: {
    unitSystem: "metric",
    biologicalSex: "prefer_not_to_say",
    preferNotToSay: false,
    hideWeightTrends: false,
    heightCm: "170",
    weightKg: "70",
    waistCm: "",
    heightFt: "5",
    heightIn: "7",
    weightLbs: "154",
    waistIn: "",
    bodyFatPct: "",
  },
  lifestyle: {
    workSchedule: "desk_9_5",
    activityLevel: "moderately_active",
    wakeTime: "07:00",
    sleepTime: "22:30",
    weeklyDays: 4,
    workoutMinutes: 45,
    homeEquipment: [],
  },
  food: {
    dietaryPattern: "vegetarian",
    restrictions: [],
    fastingDays: [],
    cuisines: ["indian_home"],
    cookingAvailability: "daily_fresh",
    mealsPerDay: 3,
  },
  screening: {
    parqResponses: {
      chest_pain: false,
      dizziness: false,
      bone_joint_pain: false,
      heart_blood_pressure_meds: false,
      other_physical_reason: false,
    },
    conditions: [],
    pregnancyOrBreastfeeding: false,
    injuries: [],
    edSafeguardFlag: false,
    noNumbersMode: false,
  },
  reminders: {
    notificationTone: "gentle",
    dailyReminderCap: 4,
    quietHoursStart: "22:30",
    quietHoursEnd: "07:00",
    workoutReminders: true,
    mealReminders: true,
    hydrationReminders: true,
    socialNotifications: false,
  },
  consents: ALL_FALSE_CONSENTS,
  permissions: {
    cameraPrePromptAck: false,
    notificationsPrePromptAck: false,
    healthSyncPrePromptAck: false,
  },
};
