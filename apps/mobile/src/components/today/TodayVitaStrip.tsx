import React from "react";
import { buildDeterministicVitaTip } from "@/src/components/today/todayHelpers";
import { ActionCard } from "@/src/components/ui/ActionCard";
import type { HydrationToday, NutritionSummary } from "@/src/lib/api";

export interface TodayVitaStripProps {
  readonly nutrition: NutritionSummary | null;
  readonly hydration: HydrationToday | null;
  readonly workoutTitle?: string | null;
  readonly workoutCompleted: boolean;
  readonly isRestDay: boolean;
  readonly remainingMissionsCount: number;
  readonly dismissed: boolean;
  readonly onDismiss: () => void;
  readonly onAskVita: () => void;
}

export function TodayVitaStrip({
  nutrition,
  hydration,
  workoutTitle,
  workoutCompleted,
  isRestDay,
  remainingMissionsCount,
  dismissed,
  onDismiss,
  onAskVita,
}: TodayVitaStripProps) {
  if (dismissed) return null;

  const tip = buildDeterministicVitaTip({
    nutrition,
    hydration,
    workoutTitle,
    workoutCompleted,
    isRestDay,
    remainingMissionsCount,
  });

  if (!tip) return null;

  return (
    <ActionCard
      testID="today-vita-strip"
      domain="vita"
      category="VITA Insight"
      badgeLabel={tip.badgeLabel}
      title={tip.title}
      description={tip.description}
      primaryLabel="Ask VITA"
      onPrimary={onAskVita}
      dismissLabel="Dismiss VITA suggestion"
      onDismiss={onDismiss}
    />
  );
}
