import React from "react";
import {
  normalizeTimelineStatus,
  resolveMissionDomain,
  selectNextUpMission,
} from "@/src/components/today/todayHelpers";
import { ActionCard } from "@/src/components/ui/ActionCard";
import type { ScheduleItem } from "@/src/lib/api";
import { formatMissionStatus } from "@/src/lib/copy";
import { isSelfPacedActivity } from "@/src/lib/schedule";

export interface TodayNextUpCardProps {
  readonly schedule: readonly ScheduleItem[];
  readonly completingItemId: string | null;
  readonly loggingWaterMl: number | null;
  readonly onQuickWater: (amountMl?: number) => void;
  readonly onMarkDone: (item: ScheduleItem) => void;
  readonly onVerify: (item: ScheduleItem) => void;
  readonly onAdapt: (item: ScheduleItem) => void;
  readonly onOpenTrain: () => void;
}

interface NextUpActionSpec {
  readonly description: string;
  readonly primaryLabel: string;
  readonly onPrimary: () => void;
}

function resolveActionSpec(
  mission: ScheduleItem,
  handlers: {
    readonly onQuickWater: (amountMl?: number) => void;
    readonly onMarkDone: (item: ScheduleItem) => void;
    readonly onVerify: (item: ScheduleItem) => void;
    readonly onOpenTrain: () => void;
  }
): NextUpActionSpec {
  const time = mission.scheduled_time;
  if (isSelfPacedActivity(mission.activity_type)) {
    return {
      description: `${time} · Self-paced check-in when you are ready`,
      primaryLabel: "Mark done",
      onPrimary: () => handlers.onMarkDone(mission),
    };
  }

  switch (mission.activity_type) {
    case "hydration":
    case "drinking_water":
      return {
        description: `${time} · 1-tap 250 ml hydration check-in`,
        primaryLabel: "Log +250 ml",
        onPrimary: () => handlers.onQuickWater(250),
      };
    case "meal":
    case "eating_breakfast":
    case "eating_lunch":
    case "eating_snack":
    case "eating_dinner":
    case "eating_other":
      return {
        description: `${time} · Capture meal photo (+20 verified XP)`,
        primaryLabel: "Scan Food",
        onPrimary: () => handlers.onVerify(mission),
      };
    case "workout":
      return {
        description: `${time} · Open your guided session in Train`,
        primaryLabel: "Open Train",
        onPrimary: handlers.onOpenTrain,
      };
    default:
      return {
        description: `${time} · Live Camera activity verification (+25 XP)`,
        primaryLabel: "Verify",
        onPrimary: () => handlers.onVerify(mission),
      };
  }
}

export function TodayNextUpCard({
  schedule,
  completingItemId,
  loggingWaterMl,
  onQuickWater,
  onMarkDone,
  onVerify,
  onAdapt,
  onOpenTrain,
}: TodayNextUpCardProps) {
  if (schedule.length === 0) {
    return (
      <ActionCard
        testID="today-next-up-empty"
        domain="train"
        category="Next Up"
        badgeLabel="Ready"
        title="Build today's rhythm"
        description="Open Train to preview or start a guided session aligned to your schedule."
        primaryLabel="Open Train"
        onPrimary={onOpenTrain}
      />
    );
  }

  const mission = selectNextUpMission(schedule);
  if (!mission) {
    return (
      <ActionCard
        testID="today-next-up-complete"
        domain="rest"
        category="Next Up"
        badgeLabel="Complete"
        title="All scheduled items wrapped"
        description="Every mission for today is settled. Take a calm breath and protect your rest."
        primaryLabel="Open Train"
        onPrimary={onOpenTrain}
      />
    );
  }

  const domain = resolveMissionDomain(mission.activity_type);
  const status = normalizeTimelineStatus(mission.status);
  const badgeLabel = formatMissionStatus(status);
  const actionSpec = resolveActionSpec(mission, {
    onQuickWater,
    onMarkDone,
    onVerify,
    onOpenTrain,
  });
  const isFlowLoading =
    (mission.activity_type === "hydration" || mission.activity_type === "drinking_water") &&
    loggingWaterMl !== null;

  return (
    <ActionCard
      testID="today-next-up-card"
      domain={domain}
      category="Next Up"
      badgeLabel={badgeLabel}
      title={mission.title}
      description={actionSpec.description}
      primaryLabel={actionSpec.primaryLabel}
      onPrimary={actionSpec.onPrimary}
      secondaryLabel="Adapt"
      onSecondary={() => onAdapt(mission)}
      loading={completingItemId === mission.id || isFlowLoading}
    />
  );
}
