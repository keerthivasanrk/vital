export type BeverageTypeLabel =
  | "water"
  | "ors_electrolyte"
  | "coconut_water"
  | "milk"
  | "buttermilk"
  | "tea"
  | "coffee"
  | "custom";

export type ReadinessBandLabel = "recover" | "steady" | "primed";

export type WorkoutModalityLabel =
  | "running"
  | "cycling"
  | "walking"
  | "mobility"
  | "sports";

export type PersonalRecordTypeLabel =
  | "weight_kg"
  | "estimated_1rm_kg"
  | "max_reps"
  | "hold_seconds"
  | "fastest_pace_sec_per_km"
  | "distance_km";

export type RecoveryCategoryLabel = "breathwork" | "mobility" | "wind_down";

export type ReminderSkipReasonLabel =
  | "recent_log_cooldown"
  | "quiet_hours_active"
  | "goal_reached"
  | "daily_cap_reached"
  | "smart_reminders_disabled";

export const BEVERAGE_TYPE_LABELS: Readonly<Record<BeverageTypeLabel, string>> = {
  water: "Water",
  ors_electrolyte: "ORS / Electrolyte",
  coconut_water: "Coconut Water",
  milk: "Milk",
  buttermilk: "Buttermilk",
  tea: "Tea",
  coffee: "Coffee",
  custom: "Custom Beverage",
};

export const READINESS_BAND_LABELS: Readonly<Record<ReadinessBandLabel, string>> = {
  recover: "Recover",
  steady: "Steady",
  primed: "Primed",
};

export const WORKOUT_MODALITY_LABELS: Readonly<Record<WorkoutModalityLabel, string>> = {
  running: "Running",
  cycling: "Cycling",
  walking: "Walking",
  mobility: "Mobility",
  sports: "Sports",
};

export const PERSONAL_RECORD_TYPE_LABELS: Readonly<Record<PersonalRecordTypeLabel, string>> = {
  weight_kg: "Heaviest Load (kg)",
  estimated_1rm_kg: "Estimated 1RM (kg)",
  max_reps: "Max Reps",
  hold_seconds: "Longest Hold (s)",
  fastest_pace_sec_per_km: "Fastest Pace",
  distance_km: "Longest Distance (km)",
};

export const RECOVERY_CATEGORY_LABELS: Readonly<Record<RecoveryCategoryLabel, string>> = {
  breathwork: "Breathwork",
  mobility: "Mobility",
  wind_down: "Wind-Down",
};

export const REMINDER_SKIP_REASON_LABELS: Readonly<Record<ReminderSkipReasonLabel, string>> = {
  recent_log_cooldown: "Paused briefly after your recent sip",
  quiet_hours_active: "Paused during quiet hours",
  goal_reached: "Daily hydration target reached",
  daily_cap_reached: "Daily reminder limit reached",
  smart_reminders_disabled: "Smart reminders paused",
};

export type SkillTreeChainLabel =
  | "pushups"
  | "pullups"
  | "dips"
  | "squat_pistol"
  | "hinge_bridge"
  | "core_hold"
  | "handstand"
  | "planche_lever";

export const SKILL_TREE_CHAIN_LABELS: Readonly<Record<SkillTreeChainLabel, string>> = {
  pushups: "Push-Up Ladder",
  pullups: "Pull-Up Ladder",
  dips: "Dips Progression",
  squat_pistol: "Squat to Pistol",
  hinge_bridge: "Hinge & Nordic",
  core_hold: "Core & L-Sit",
  handstand: "Handstand Balance",
  planche_lever: "Planche & Levers",
};

export const EQUIPMENT_LABELS: Readonly<Record<string, string>> = {
  none: "Bodyweight",
  barbell: "Barbell",
  dumbbells: "Dumbbells",
  kettlebell: "Kettlebell",
  pullup_bar: "Pull-Up Bar",
  resistance_band: "Resistance Band",
  dip_bars: "Dip Bars",
  rings: "Gymnastic Rings",
  bench: "Bench",
  mat: "Yoga Mat",
  bike: "Bike",
  jump_rope: "Jump Rope",
  cable_machine: "Cable Machine",
  medicine_ball: "Medicine Ball",
  foam_roller: "Foam Roller",
};

export const MUSCLE_VOLUME_STATUS_LABELS: Readonly<Record<string, string>> = {
  building: "Building",
  optimal: "Optimal (10–20)",
  high: "High Volume",
};
