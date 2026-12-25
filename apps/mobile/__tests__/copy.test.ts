import {
  formatActivityType,
  formatConsentLabel,
  formatCookingRichness,
  formatDietaryPattern,
  formatDifficulty,
  formatEvidenceStatus,
  formatExerciseCategory,
  formatFastingMode,
  formatFoodModerationStatus,
  formatFoodReportStatus,
  formatFoodUnit,
  formatInboxMessageType,
  formatLeaderboardCategory,
  formatMealInputMethod,
  formatMealType,
  formatMissionStatus,
  formatModality,
  formatNutrientConfidence,
  formatNutrientStatus,
  formatPostType,
  formatReviewStatus,
  formatSubscriptionPlan,
  formatSupplementEntryKind,
  formatTargetMode,
  formatThemeMode,
  formatTrainingStyle,
  formatUtensilPreset,
  formatVisibility,
  formatWorkoutStatus,
} from "@/src/lib/copy";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";

describe("copy enum formatters", () => {
  const cases: readonly (readonly [string, (val: string) => string, readonly string[]])[] = [
    ["EvidenceStatus", formatEvidenceStatus, ["evidence_accepted", "review_required", "rejected"]],
    [
      "MissionStatus",
      formatMissionStatus,
      ["upcoming", "due", "overdue", "skipped", "adapted", "done", "pending", "completed"],
    ],
    [
      "WorkoutStatus",
      formatWorkoutStatus,
      ["scheduled", "planned", "in_progress", "completed", "rescheduled", "skipped", "cancelled"],
    ],
    ["CookingRichness", formatCookingRichness, ["home_light", "standard", "restaurant_rich"]],
    ["MealType", formatMealType, ["breakfast", "lunch", "snack", "dinner", "other"]],
    [
      "LeaderboardCategory",
      formatLeaderboardCategory,
      ["consistency", "walking", "calisthenics", "nutrition"],
    ],
    [
      "InboxMessageType",
      formatInboxMessageType,
      [
        "text",
        "shared_workout",
        "shared_meal",
        "shared_post",
        "shared_challenge",
        "shared_achievement",
      ],
    ],
    ["SubscriptionPlan", formatSubscriptionPlan, ["free", "plus", "pro", "plus_annual"]],
    [
      "TrainingStyle",
      formatTrainingStyle,
      ["gym", "calisthenics", "home", "cardio", "yoga", "general_fitness"],
    ],
    ["ExerciseDifficulty", formatDifficulty, ["beginner", "intermediate", "advanced"]],
    [
      "ExerciseCategory",
      formatExerciseCategory,
      [
        "gym",
        "calisthenics",
        "home",
        "cardio",
        "yoga",
        "general_fitness",
        "training",
        "mobility",
        "strength",
        "core",
        "upper_body",
        "lower_body",
        "full_body",
      ],
    ],
    [
      "ActivityType",
      formatActivityType,
      [
        "wake_up",
        "hydration",
        "movement",
        "meal",
        "workout",
        "recovery",
        "sleep_prep",
        "walking",
        "running",
        "cycling",
        "yoga",
        "sleep",
        "cooking",
        "gym",
        "home_workout",
        "calisthenics",
        "drinking_water",
        "eating_breakfast",
        "eating_lunch",
        "eating_snack",
        "eating_dinner",
        "eating_other",
      ],
    ],
    ["UtensilPreset", formatUtensilPreset, ["small_katori", "medium_bowl", "large_bowl"]],
    [
      "FoodUnit",
      formatFoodUnit,
      [
        "small_katori",
        "medium_bowl",
        "large_bowl",
        "cup",
        "tbsp",
        "tsp",
        "glass",
        "roti",
        "piece",
        "grams",
      ],
    ],
    ["FastingMode", formatFastingMode, ["Navratri", "Ramadan", "Ekadashi", "Intermittent", "custom"]],
    ["SupplementEntryKind", formatSupplementEntryKind, ["supplement", "fasting", "alcohol"]],
    ["NutrientStatus", formatNutrientStatus, ["not_available", "low", "on_track", "high", "above_ul"]],
    ["FoodModerationStatus", formatFoodModerationStatus, ["pending", "approved", "rejected"]],
    ["FoodReportStatus", formatFoodReportStatus, ["open", "resolved_updated", "dismissed"]],
    ["TargetModeLabel", formatTargetMode, ["recommended", "custom"]],
    ["MealInputMethod", formatMealInputMethod, ["camera", "voice", "text", "barcode", "recipe"]],
    [
      "PostType",
      formatPostType,
      ["flex", "workout", "meal", "milestone", "transformation", "clip", "general"],
    ],
    ["PostVisibility", formatVisibility, ["friends", "public", "private"]],
    ["ThemeLabelMode", formatThemeMode, ["system", "dark", "light"]],
    [
      "NutrientConfidence",
      formatNutrientConfidence,
      ["direct_match", "estimated", "reference_derived"],
    ],
    [
      "DietaryPattern",
      formatDietaryPattern,
      ["vegetarian", "eggitarian", "non_vegetarian", "vegan", "jain"],
    ],
    [
      "TrainingModality",
      formatModality,
      ["gym", "home", "calisthenics", "running", "cycling", "yoga", "walking", "mobility", "sports"],
    ],
    [
      "ReferenceReviewStatus",
      formatReviewStatus,
      ["pending_clinical_signoff", "approved"],
    ],
    [
      "ConsentType",
      formatConsentLabel,
      [
        "health_data_processing",
        "photo_analysis",
        "ai_personalization",
        "sensor_health_sync",
        "analytics_telemetry",
        "marketing_updates",
      ],
    ],
  ];

  it.each(cases)(
    "maps every %s variant to human-readable text without underscores",
    (_name, formatter, variants) => {
      for (const raw of variants) {
        const formatted = formatter(raw);
        expect(formatted.length).toBeGreaterThan(0);
        expect(formatted).not.toContain("_");
        expect(formatted).not.toBe(raw);
      }
    }
  );

  it("maps domain-specific VITAL terminology accurately", () => {
    expect(formatVisibility("friends")).toBe("Chasers");
    expect(formatVisibility("private")).toBe("Only You");
    expect(formatMissionStatus("overdue")).toBe("Still open");
    expect(formatEvidenceStatus("evidence_accepted")).toBe("Verified");
    expect(formatUtensilPreset("small_katori")).toBe("Small Katori");
    expect(formatTrainingStyle("general_fitness")).toBe("General Fitness");
    expect(formatReviewStatus("pending_clinical_signoff")).toBe("Pending Clinical Review");
    expect(formatReviewStatus("approved")).toBe("Clinician Reviewed");
    expect(formatDietaryPattern("non_vegetarian")).toBe("Non-Vegetarian");
    expect(formatConsentLabel("health_data_processing")).toBe("Health Data Processing (DPDP)");
    expect(formatFoodUnit("grams")).toBe("Grams (g)");
    expect(formatFastingMode("Navratri")).toBe("Navratri Fast");
    expect(formatNutrientStatus("not_available")).toBe("Not available");
    expect(formatNutrientStatus("on_track")).toBe("On Track");
  });

  it("keeps FUEL v2 locale keys aligned across en, hi, and ta", () => {
    const enFuelKeys = Object.keys(enLocale.fuel).sort();
    const hiFuelKeys = Object.keys(hiLocale.fuel).sort();
    const taFuelKeys = Object.keys(taLocale.fuel).sort();
    expect(hiFuelKeys).toEqual(enFuelKeys);
    expect(taFuelKeys).toEqual(enFuelKeys);
    expect(enLocale.fuel.bestFitPlan).toBe("Best-fit plan for today");
    expect(enLocale.fuel.photoAssistBadge).toBe("Photo Assist (Manual Confirm)");
    expect(enLocale.fuel.notAvailableInLogged).toBe("Not available in logged foods");
    expect(enLocale.fuel.reportError).toBe("Report an error");
  });
});
