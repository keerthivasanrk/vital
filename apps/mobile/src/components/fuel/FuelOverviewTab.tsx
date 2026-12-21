import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { NutrientBar } from "@/src/components/ui/NutrientBar";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { NutritionSummary } from "@/src/lib/api";
import { formatMealType } from "@/src/lib/copy";
import { formatCalories, formatGrams, formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface MealRecommendationItem {
  readonly title: string;
  readonly protein_g: number;
  readonly calories: number;
  readonly prep_minutes: number;
}

interface FuelOverviewTabProps {
  readonly summary: NutritionSummary | null;
  readonly recs: readonly MealRecommendationItem[];
  readonly onOpenEditor: () => void;
}

export function FuelOverviewTab({ summary, recs, onOpenEditor }: FuelOverviewTabProps) {
  const { palette } = useTheme();

  return (
    <>
      <VitalSurface style={{ gap: SPACING.md }}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Macronutrients</Text>
        <NutrientBar
          label="Protein"
          consumed={summary?.consumed.protein_g ?? 0}
          target={summary?.targets.protein_g ?? 120}
          unit="g"
          color={palette.accentLime}
          confidence="Deterministic target · ISSN / goal-adjusted"
        />
        <NutrientBar
          label="Carbohydrates"
          consumed={summary?.consumed.carbs_g ?? 0}
          target={summary?.targets.carbs_g ?? 220}
          unit="g"
          color={palette.accentCyan}
        />
        <NutrientBar
          label="Fat"
          consumed={summary?.consumed.fat_g ?? 0}
          target={summary?.targets.fat_g ?? 65}
          unit="g"
          color={palette.accentAI}
        />
        <NutrientBar
          label="Dietary Fibre"
          consumed={summary?.consumed.fibre_g ?? 0}
          target={summary?.targets.fibre_g ?? 30}
          unit="g"
          color={palette.success}
        />
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.md }}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Meal Breakdown</Text>
        {(["breakfast", "lunch", "snack", "dinner"] as const).map((slot) => {
          const items = summary?.meal_breakdown?.[slot] ?? [];
          const slotKcal = items.reduce((s, m) => s + m.total_calories, 0);
          return (
            <View key={slot} style={[styles.rowBetween, { paddingVertical: 6 }]}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {formatMealType(slot)} ({formatNumber(items.length)})
              </Text>
              <Text style={[TYPE.secondary, styles.tabular, { color: palette.textSecondary }]}>
                {formatCalories(slotKcal)}
              </Text>
            </View>
          );
        })}
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.sm }}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          Suggested Meals for Remaining Targets
        </Text>
        {recs.length === 0 ? (
          <EmptyState
            title="No meal suggestions yet"
            description="Log a meal or customize your daily targets to see tailored meal ideas."
            actionLabel="Open Editor & Search"
            onAction={onOpenEditor}
          />
        ) : (
          recs.map((r) => (
            <View key={r.title} style={[styles.recRow, { borderColor: palette.divider }]}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{r.title}</Text>
              <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
                {formatCalories(r.calories)} · {formatGrams(r.protein_g)} protein · ~
                {formatNumber(r.prep_minutes)} min
              </Text>
            </View>
          ))
        )}
      </VitalSurface>
    </>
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
  recRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
