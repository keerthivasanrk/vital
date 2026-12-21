import type { ScheduleItem } from "@/src/lib/api";

const ACTIVITY_XP_CODE_MAP: Readonly<Record<string, string>> = {
  gym: "complete_workout",
  home_workout: "complete_workout",
  calisthenics: "complete_workout",
  yoga: "complete_workout",
  workout: "complete_workout",
  running: "movement_goal",
  movement: "movement_goal",
  drinking_water: "hydration_target",
  hydration: "hydration_target",
  eating_breakfast: "meal_logging",
  eating_lunch: "meal_logging",
  eating_dinner: "meal_logging",
  meal: "meal_logging",
};

export function resolveActivityXpCode(activityType: string): string | undefined {
  return ACTIVITY_XP_CODE_MAP[activityType];
}

export function resolveMissionVerifyActivityType(item: ScheduleItem): string {
  switch (item.activity_type) {
    case "meal":
      return "eating_lunch";
    case "hydration":
      return "drinking_water";
    case "workout":
      return typeof item.details?.training_style === "string"
        ? item.details.training_style
        : "gym";
    default:
      return "running";
  }
}

export const SELF_PACED_ACTIVITY_TYPES = new Set<string>([
  "wake_up",
  "sleep_prep",
  "recovery",
]);

export function isSelfPacedActivity(activityType: string): boolean {
  return SELF_PACED_ACTIVITY_TYPES.has(activityType);
}

export function isMissionDone(status: string): boolean {
  return status === "done" || status === "completed";
}

export function isMissionClosed(status: string): boolean {
  return isMissionDone(status) || status === "skipped";
}

export interface GroupedSchedule {
  readonly now: readonly ScheduleItem[];
  readonly next: readonly ScheduleItem[];
  readonly later: readonly ScheduleItem[];
  readonly done: readonly ScheduleItem[];
  readonly activeCount: number;
}

export function groupScheduleMissions(
  items: readonly ScheduleItem[],
  maxVisibleActive = 5
): {
  readonly grouped: GroupedSchedule;
  readonly visibleNow: readonly ScheduleItem[];
  readonly visibleNext: readonly ScheduleItem[];
  readonly visibleLater: readonly ScheduleItem[];
  readonly hasHiddenActive: boolean;
} {
  const now: ScheduleItem[] = [];
  const upcomingPool: ScheduleItem[] = [];
  const done: ScheduleItem[] = [];

  for (const item of items) {
    if (isMissionClosed(item.status)) {
      done.push(item);
    } else if (item.status === "due" || item.status === "overdue") {
      now.push(item);
    } else {
      upcomingPool.push(item);
    }
  }

  const next = upcomingPool.slice(0, 2);
  const later = upcomingPool.slice(2);
  const activeCount = now.length + next.length + later.length;

  let remainingBudget = maxVisibleActive;
  const visibleNow = now.slice(0, remainingBudget);
  remainingBudget = Math.max(0, remainingBudget - visibleNow.length);
  const visibleNext = next.slice(0, remainingBudget);
  remainingBudget = Math.max(0, remainingBudget - visibleNext.length);
  const visibleLater = later.slice(0, remainingBudget);

  return {
    grouped: { now, next, later, done, activeCount },
    visibleNow,
    visibleNext,
    visibleLater,
    hasHiddenActive: activeCount > maxVisibleActive,
  };
}
