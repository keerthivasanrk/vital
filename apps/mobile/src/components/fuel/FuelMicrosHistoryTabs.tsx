import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { NutrientBar } from "@/src/components/ui/NutrientBar";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { NutritionSummary } from "@/src/lib/api";
import { formatNutrientConfidence } from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { formatLocalDate } from "@/src/lib/timezone";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface FuelMicrosTabProps {
  readonly summary: NutritionSummary | null;
  readonly onOpenEditor: () => void;
}

export function FuelMicrosTab({ summary, onOpenEditor }: FuelMicrosTabProps) {
  const { palette } = useTheme();
  const details = summary?.micronutrients_detail ?? [];

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Vitamins &amp; Minerals</Text>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        {summary?.single_day_disclaimer ??
          "Single-day food logs show estimated intake vs reference guidelines and do not diagnose deficiencies."}
      </Text>
      {details.length === 0 ? (
        <EmptyState
          title="No micronutrient breakdown yet"
          description="Log a meal today to inspect estimated vitamin and mineral intake against reference values."
          actionLabel="Log a Meal"
          onAction={onOpenEditor}
          accent="cyan"
        />
      ) : (
        details.map((m) => (
          <NutrientBar
            key={m.key}
            label={`${m.label} (${m.category === "vitamins" ? "Vitamin" : "Mineral"})`}
            consumed={m.consumed}
            target={m.target}
            unit={m.unit}
            color={m.category === "vitamins" ? palette.accentAI : palette.accentCyan}
            confidence={`${m.source} · ${formatNutrientConfidence(m.confidence)}`}
          />
        ))
      )}
    </VitalSurface>
  );
}

interface FuelHistoryTabProps {
  readonly history: readonly {
    readonly date: string;
    readonly calories: number;
    readonly protein_g: number;
  }[];
  readonly onOpenEditor: () => void;
}

export function FuelHistoryTab({ history, onOpenEditor }: FuelHistoryTabProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>7-Day Intake History</Text>
      {history.length === 0 ? (
        <EmptyState
          title="No meals logged in the past 7 days"
          description="Log your first meal via live camera scan or the food search editor to track trends."
          actionLabel="Add a Meal"
          onAction={onOpenEditor}
        />
      ) : (
        history.map((day) => (
          <View key={day.date} style={styles.rowBetween}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {formatLocalDate(day.date)}
            </Text>
            <Text style={[TYPE.secondary, styles.tabular, { color: palette.textSecondary }]}>
              {formatCalories(day.calories)} · {formatGrams(day.protein_g)} protein
            </Text>
          </View>
        ))
      )}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
