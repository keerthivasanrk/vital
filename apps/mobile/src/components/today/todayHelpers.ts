import type { TimelineItemStatus } from "@/src/components/ui/TimelineItem";
import type { HydrationToday, NutritionSummary, ScheduleItem } from "@/src/lib/api";
import { formatHydrationMl } from "@/src/lib/format";
import { isMissionClosed } from "@/src/lib/schedule";
import type { AuraDomain } from "@/src/theme/tokens";

export interface VitaTipContent {
  readonly id: string;
  readonly badgeLabel: string;
  readonly title: string;
  readonly description: string;
}

export type DayWrapReflectionId = "calm" | "energized" | "tired" | "recovering";

export interface DayWrapReflectionOption {
  readonly id: DayWrapReflectionId;
  readonly label: string;
  readonly acknowledgment: string;
}

export const DAY_WRAP_REFLECTIONS: readonly DayWrapReflectionOption[] = [
  { id: "calm", label: "Calm", acknowledgment: "Steadiness noted. Wishing you restful sleep tonight." },
  { id: "energized", label: "Energized", acknowledgment: "Glad today felt strong. Carry that calm into rest." },
  {
    id: "tired",
    label: "Tired",
    acknowledgment: "Thank you for checking in. Lighter recovery tomorrow is always welcome.",
  },
  { id: "recovering", label: "Recovering", acknowledgment: "Respecting recovery builds durable strength." },
] as const;

const XP_TIERS: readonly { readonly minXp: number; readonly title: string }[] = [
  { minXp: 3000, title: "Legend" },
  { minXp: 1800, title: "Elite" },
  { minXp: 1000, title: "Athlete" },
  { minXp: 500, title: "Builder" },
  { minXp: 150, title: "Mover" },
  { minXp: 0, title: "Beginner" },
] as const;

export function getTimeGreeting(hour = new Date().getHours()): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function resolveXpRankTitle(totalXp: number, explicitTitle?: string | null): string {
  const cleaned = explicitTitle?.trim();
  if (cleaned && cleaned.length > 0 && cleaned !== "Beginner") {
    return cleaned;
  }
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, totalXp) : 0;
  for (const tier of XP_TIERS) {
    if (safeXp >= tier.minXp) return tier.title;
  }
  return "Beginner";
}

export function resolveMissionDomain(activityType: string): AuraDomain {
  switch (activityType) {
    case "meal":
    case "cooking":
    case "eating_breakfast":
    case "eating_lunch":
    case "eating_snack":
    case "eating_dinner":
    case "eating_other":
      return "fuel";
    case "hydration":
    case "drinking_water":
      return "flow";
    case "recovery":
    case "sleep_prep":
    case "sleep":
    case "wake_up":
      return "rest";
    default:
      return "train";
  }
}

export function normalizeTimelineStatus(status: string): TimelineItemStatus {
  switch (status) {
    case "due":
      return "due";
    case "overdue":
      return "overdue";
    case "skipped":
      return "skipped";
    case "adapted":
    case "rescheduled":
      return "adapted";
    case "done":
    case "completed":
      return "done";
    default:
      return "upcoming";
  }
}

export function selectNextUpMission(schedule: readonly ScheduleItem[]): ScheduleItem | null {
  const active = schedule.filter((item) => !isMissionClosed(item.status));
  if (active.length === 0) return null;

  const due = active.find((item) => item.status === "due");
  if (due) return due;

  const overdue = active.find((item) => item.status === "overdue");
  if (overdue) return overdue;

  const upcoming = active.find(
    (item) => item.status === "upcoming" || item.status === "pending" || item.status === "adapted"
  );
  return upcoming ?? active[0] ?? null;
}

export function buildDeterministicVitaTip(params: {
  readonly nutrition: NutritionSummary | null;
  readonly hydration: HydrationToday | null;
  readonly workoutTitle?: string | null;
  readonly workoutCompleted: boolean;
  readonly isRestDay: boolean;
  readonly remainingMissionsCount: number;
}): VitaTipContent | null {
  const { nutrition, hydration, workoutTitle, workoutCompleted, isRestDay, remainingMissionsCount } =
    params;

  if (isRestDay) {
    return {
      id: "rest-day",
      badgeLabel: "Recovery",
      title: "Rest day supports tomorrow's energy",
      description:
        "Steady hydration and comfortable meals help your body adapt on planned recovery days.",
    };
  }
  if (hydration && hydration.remaining_ml >= 500) {
    return {
      id: "hydration-gap",
      badgeLabel: "Flow",
      title: `${formatHydrationMl(hydration.remaining_ml)} left toward today's Flow target`,
      description:
        "A quick glass of water now keeps your hydration steady without catching up late.",
    };
  }
  if (nutrition && nutrition.remaining.protein_g >= 20) {
    return {
      id: "protein-gap",
      badgeLabel: "Fuel",
      title: `${Math.round(nutrition.remaining.protein_g)} g protein remaining today`,
      description:
        "Ask VITA for simple meal ideas aligned with your preferences and remaining protein.",
    };
  }
  if (workoutTitle && !workoutCompleted) {
    return {
      id: "workout-ready",
      badgeLabel: "Train",
      title: `${workoutTitle} is scheduled today`,
      description:
        "Short on time? VITA can adapt your session into a 20-minute express home flow.",
    };
  }
  if (remainingMissionsCount === 0) {
    return {
      id: "day-complete",
      badgeLabel: "Rhythm",
      title: "Core targets are covered for today",
      description: "Review today's rhythm or preview tomorrow's plan calmly with VITA.",
    };
  }
  return {
    id: "open-items",
    badgeLabel: "Check-in",
    title: `${remainingMissionsCount} activity item(s) still open`,
    description: "Ask VITA to adjust timing or adapt any item to fit how today feels.",
  };
}
