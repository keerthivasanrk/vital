import React from "react";
import { buildDeterministicVitaTip } from "@/src/components/today/todayHelpers";
import { ActionCard } from "@/src/components/ui/ActionCard";
import type { CoachProactiveInsightItem, HydrationToday, NutritionSummary } from "@/src/lib/api";
import { formatActivityType } from "@/src/lib/copy";

const INSIGHT_BADGE_LABELS: Readonly<Record<string, string>> = {
  recovery: "Recovery",
  nutrition: "Fuel",
  hydration: "Flow",
  consistency: "Rhythm",
};

function formatInsightCategory(category: string): string {
  const key = category.trim().toLowerCase();
  return INSIGHT_BADGE_LABELS[key] ?? formatActivityType(key);
}

export interface TodayVitaStripProps {
  readonly nutrition: NutritionSummary | null;
  readonly hydration: HydrationToday | null;
  readonly workoutTitle?: string | null;
  readonly workoutCompleted: boolean;
  readonly isRestDay: boolean;
  readonly remainingMissionsCount: number;
  readonly proactiveInsight?: CoachProactiveInsightItem | null;
  readonly dismissed: boolean;
  readonly onDismiss: () => void;
  readonly onAskVita: () => void;
  readonly onMuteCategory?: (category: string) => void;
}

export function TodayVitaStrip({
  nutrition,
  hydration,
  workoutTitle,
  workoutCompleted,
  isRestDay,
  remainingMissionsCount,
  proactiveInsight,
  dismissed,
  onDismiss,
  onAskVita,
  onMuteCategory,
}: TodayVitaStripProps) {
  if (dismissed) return null;

  if (proactiveInsight) {
    return (
      <ActionCard
        testID="today-vita-strip"
        domain="vita"
        category="VITA Insight"
        badgeLabel={formatInsightCategory(proactiveInsight.category)}
        title={proactiveInsight.title}
        description={proactiveInsight.message}
        primaryLabel="Ask VITA"
        onPrimary={onAskVita}
        secondaryLabel={onMuteCategory ? "Mute topic" : undefined}
        onSecondary={onMuteCategory ? () => onMuteCategory(proactiveInsight.category) : undefined}
        dismissLabel="Dismiss VITA suggestion"
        onDismiss={onDismiss}
      />
    );
  }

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
