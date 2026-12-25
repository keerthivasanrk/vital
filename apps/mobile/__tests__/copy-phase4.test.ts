import {
  formatBeverageType,
  formatPersonalRecordType,
  formatReadinessBand,
  formatRecoveryCategory,
  formatReminderSkipReason,
  formatTrainingStyle,
  formatWorkoutModality,
} from "@/src/lib/copy";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";

describe("Phase 4 FLOW, REST, and TRAIN v2 copy formatters & locales", () => {
  const cases: readonly (readonly [string, (val: string) => string, readonly string[]])[] = [
    [
      "BeverageType",
      formatBeverageType,
      ["water", "ors_electrolyte", "coconut_water", "milk", "buttermilk", "tea", "coffee", "custom"],
    ],
    ["ReadinessBand", formatReadinessBand, ["recover", "steady", "primed"]],
    [
      "WorkoutModality",
      formatWorkoutModality,
      ["running", "cycling", "walking", "mobility", "sports"],
    ],
    [
      "TrainingStyleWithModalities",
      formatTrainingStyle,
      ["running", "cycling", "walking", "mobility", "sports"],
    ],
    [
      "PersonalRecordType",
      formatPersonalRecordType,
      ["weight_kg", "estimated_1rm_kg", "max_reps", "hold_seconds", "fastest_pace_sec_per_km", "distance_km"],
    ],
    ["RecoveryCategory", formatRecoveryCategory, ["breathwork", "mobility", "wind_down"]],
    [
      "ReminderSkipReason",
      formatReminderSkipReason,
      [
        "recent_log_cooldown",
        "quiet_hours_active",
        "goal_reached",
        "daily_cap_reached",
        "smart_reminders_disabled",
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

  it("maps domain-specific Phase 4 copy and keeps en/hi/ta locale keys aligned", () => {
    expect(formatBeverageType("ors_electrolyte")).toBe("ORS / Electrolyte");
    expect(formatPersonalRecordType("fastest_pace_sec_per_km")).toBe("Fastest Pace");
    expect(formatReminderSkipReason("recent_log_cooldown")).toBe("Paused briefly after your recent sip");

    for (const section of ["flow", "rest", "train"] as const) {
      const enKeys = Object.keys(enLocale[section]).sort();
      const hiKeys = Object.keys(hiLocale[section]).sort();
      const taKeys = Object.keys(taLocale[section]).sort();
      expect(hiKeys).toEqual(enKeys);
      expect(taKeys).toEqual(enKeys);
    }
  });
});
