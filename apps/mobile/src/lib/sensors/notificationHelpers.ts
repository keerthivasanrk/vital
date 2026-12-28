import type { HydrationReminderSchedule } from "@/src/lib/api";
import { formatReminderSkipReason } from "@/src/lib/copy";
import { formatHydrationMl } from "@/src/lib/format";

export type VitalNotificationRoute =
  | "/(tabs)" | "/(tabs)/inbox" | "/(tabs)/pulse" | "/(tabs)/you"
  | "/battles" | "/flow" | "/fuel" | "/rest" | "/train" | "/vita";

export interface ReminderSummaryView {
  readonly headline: string;
  readonly nextTimeLabel: string;
  readonly skipReasonLabels: readonly string[];
  readonly quietWindowLabel: string;
}

const CATEGORY_ROUTE_MAP: Readonly<Record<string, VitalNotificationRoute>> = {
  hydration: "/flow", meals: "/fuel", workouts: "/train", recovery: "/rest",
  battles: "/battles", social: "/(tabs)/pulse", coach_messages: "/vita",
  check_ins: "/vita", weigh_in: "/(tabs)/you", daily_drop: "/(tabs)", system: "/(tabs)",
};

const LINK_ROUTE_RULES: readonly (readonly [string, VitalNotificationRoute])[] = [
  ["hydration", "/flow"], ["/flow", "/flow"], ["meals", "/fuel"], ["/fuel", "/fuel"],
  ["workouts", "/train"], ["/train", "/train"], ["recovery", "/rest"], ["/rest", "/rest"],
  ["battles", "/battles"], ["vita", "/vita"], ["checkin", "/vita"], ["inbox", "/(tabs)/inbox"],
  ["pulse", "/(tabs)/pulse"], ["measurements", "/(tabs)/you"], ["/(tabs)/you", "/(tabs)/you"],
];

export function formatReminderSummary(schedule: HydrationReminderSchedule): ReminderSummaryView {
  const skipReasonLabels = schedule.suppressed_reasons.map((r) => formatReminderSkipReason(r));
  const quietWindowLabel = `${schedule.quiet_hours.start} – ${schedule.quiet_hours.end}`;
  if (!schedule.enabled) {
    const fallback = formatReminderSkipReason("smart_reminders_disabled");
    return {
      headline: fallback,
      nextTimeLabel: "Off",
      skipReasonLabels: skipReasonLabels.length > 0 ? skipReasonLabels : [fallback],
      quietWindowLabel,
    };
  }
  if (schedule.remaining_ml <= 0 || schedule.suppressed_reasons.includes("goal_reached")) {
    return {
      headline: formatReminderSkipReason("goal_reached"),
      nextTimeLabel: "Complete for today",
      skipReasonLabels,
      quietWindowLabel,
    };
  }
  const nextTimeLabel = schedule.next_reminder_time
    ? `Next nudge at ${schedule.next_reminder_time}`
    : "No remaining nudges today";
  const headline = schedule.scheduled_times.length > 0
    ? `${schedule.scheduled_times.length} gentle nudge(s) planned · ${formatHydrationMl(schedule.remaining_ml)} left`
    : skipReasonLabels[0] ?? "Reminders quiet for now";
  return { headline, nextTimeLabel, skipReasonLabels, quietWindowLabel };
}

export function resolveNotificationRoute(
  deepLink?: string | null,
  category?: string | null
): VitalNotificationRoute {
  const link = (deepLink ?? "").trim().toLowerCase();
  for (const [needle, route] of LINK_ROUTE_RULES) {
    if (link.includes(needle)) return route;
  }
  return CATEGORY_ROUTE_MAP[(category ?? "").trim().toLowerCase()] ?? "/(tabs)";
}
