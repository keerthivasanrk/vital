import type { ProgressRingSegment } from "@/src/components/ui/ProgressRing";
import type { HydrationToday, NutritionSummary, ScheduleItem } from "@/src/lib/api";
import { isMissionDone } from "@/src/lib/schedule";
import { type AuraDomain, type AuraThemeMode, getAuraDomainTokens } from "@/src/theme/tokens";

export interface DomainBreakdownItem {
  readonly domain: Exclude<AuraDomain, "vita">;
  readonly label: string;
  readonly progress: number;
  readonly summary: string;
  readonly colors: readonly [string, string];
  readonly accent: string;
}

const FUEL_TYPES = new Set<string>([
  "meal",
  "eating_breakfast",
  "eating_lunch",
  "eating_snack",
  "eating_dinner",
  "eating_other",
]);
const FLOW_TYPES = new Set<string>(["hydration", "drinking_water"]);
const TRAIN_TYPES = new Set<string>([
  "workout",
  "movement",
  "gym",
  "home_workout",
  "calisthenics",
  "running",
  "walking",
  "cycling",
  "yoga",
]);
const REST_TYPES = new Set<string>(["recovery", "sleep_prep", "sleep", "wake_up"]);

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function missionRatio(schedule: readonly ScheduleItem[], types: ReadonlySet<string>): number | null {
  const subset = schedule.filter((item) => types.has(item.activity_type));
  if (subset.length === 0) return null;
  const doneCount = subset.filter((item) => isMissionDone(item.status)).length;
  return clampUnit(doneCount / subset.length);
}

export function computeDomainMomentum(params: {
  readonly mode: AuraThemeMode;
  readonly schedule: readonly ScheduleItem[];
  readonly nutrition: NutritionSummary | null;
  readonly hydration: HydrationToday | null;
  readonly workoutStatus?: string | null;
  readonly isRestDay: boolean;
  readonly momentumRatio: number;
}): {
  readonly segments: readonly ProgressRingSegment[];
  readonly breakdown: readonly DomainBreakdownItem[];
} {
  const { mode, schedule, nutrition, hydration, workoutStatus, isRestDay, momentumRatio } = params;

  const fuelMissionProgress = missionRatio(schedule, FUEL_TYPES);
  const fuelCalRatio =
    nutrition && nutrition.targets.calories > 0 && nutrition.consumed.calories > 0
      ? clampUnit(nutrition.consumed.calories / nutrition.targets.calories)
      : null;
  const fuelProgress = isRestDay
    ? Math.max(fuelCalRatio ?? 0, 1)
    : fuelCalRatio ?? fuelMissionProgress ?? 0;

  const flowMissionProgress = missionRatio(schedule, FLOW_TYPES);
  const flowHydrationRatio =
    hydration && hydration.target_ml > 0
      ? clampUnit(hydration.logged_ml / hydration.target_ml)
      : null;
  const flowProgress = isRestDay
    ? Math.max(flowHydrationRatio ?? 0, 1)
    : flowHydrationRatio ?? flowMissionProgress ?? 0;

  const trainMissionProgress = missionRatio(schedule, TRAIN_TYPES);
  const workoutRatio =
    workoutStatus === "completed" ? 1 : workoutStatus === "in_progress" ? 0.5 : null;
  const trainProgress = isRestDay ? 1 : workoutRatio ?? trainMissionProgress ?? 0;

  const restMissionProgress = missionRatio(schedule, REST_TYPES);
  const restProgress = isRestDay ? 1 : restMissionProgress ?? clampUnit(momentumRatio);

  const fuelTokens = getAuraDomainTokens(mode, "fuel");
  const flowTokens = getAuraDomainTokens(mode, "flow");
  const trainTokens = getAuraDomainTokens(mode, "train");
  const restTokens = getAuraDomainTokens(mode, "rest");

  const breakdown: readonly DomainBreakdownItem[] = [
    {
      domain: "fuel",
      label: "Fuel",
      progress: fuelProgress,
      summary: "Balanced nutrition and meal check-ins toward daily targets.",
      colors: fuelTokens.gradient,
      accent: fuelTokens.accent,
    },
    {
      domain: "flow",
      label: "Flow",
      progress: flowProgress,
      summary: "Hydration logged toward your climate-aware fluid target.",
      colors: flowTokens.gradient,
      accent: flowTokens.accent,
    },
    {
      domain: "train",
      label: "Train",
      progress: trainProgress,
      summary: "Scheduled workout and movement rhythm for today.",
      colors: trainTokens.gradient,
      accent: trainTokens.accent,
    },
    {
      domain: "rest",
      label: "Rest",
      progress: restProgress,
      summary: "Recovery check-ins, wind-down, and rest-day protection.",
      colors: restTokens.gradient,
      accent: restTokens.accent,
    },
  ];

  const segments: readonly ProgressRingSegment[] = breakdown.map((item) => ({
    key: item.domain,
    progress: item.progress,
    colors: item.colors,
    label: item.label,
  }));

  return { segments, breakdown };
}
