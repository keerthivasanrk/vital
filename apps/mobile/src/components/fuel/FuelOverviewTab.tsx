import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { SecondaryButton } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { NutrientBar } from "@/src/components/ui/NutrientBar";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { NutritionSummary } from "@/src/lib/api";
import { formatMealInputMethod, formatMealType } from "@/src/lib/copy";
import { formatCalories, formatGrams, formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { formatLocalTime } from "@/src/lib/timezone";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface MealRecommendationItem {
  readonly title: string;
  readonly protein_g: number;
  readonly calories: number;
  readonly prep_minutes: number;
}

interface FuelOverviewTabProps {
  readonly summary: NutritionSummary | null;
  readonly recs: readonly MealRecommendationItem[];
  readonly noNumbersMode?: boolean;
  readonly conservativeMode?: boolean;
  readonly onOpenEditor: () => void;
  readonly onOpenMeal?: (mealId: string) => void;
  readonly onOpenNextMeal?: () => void;
}

export function FuelOverviewTab({
  summary,
  recs,
  noNumbersMode = false,
  conservativeMode = false,
  onOpenEditor,
  onOpenMeal,
  onOpenNextMeal,
}: FuelOverviewTabProps) {
  const { palette } = useTheme();
  const slots = ["breakfast", "lunch", "snack", "dinner"] as const;
  const otherMeals = summary?.meal_breakdown?.other ?? [];

  return (
    <>
      {conservativeMode ? (
        <Banner
          tone="safety"
          title="Conservative Mode Active"
          message="Safety guardrails protect steady nourishment and prevent unsafe calorie deficits."
        />
      ) : null}

      <VitalSurface style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Macronutrients</Text>
          {summary?.fasting_today ? <Badge tone="ai" label="Fasting Day Logged" /> : null}
        </View>

        {noNumbersMode ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            No-Numbers Mode is active. Aim for balanced protein, high-fibre staples, colourful
            produce, and comfortable satiety today.
          </Text>
        ) : (
          <>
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
          </>
        )}
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.md }}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Today&apos;s Meal Breakdown</Text>
        {[...slots, ...(otherMeals.length > 0 ? (["other"] as const) : [])].map((slot) => {
          const items = summary?.meal_breakdown?.[slot] ?? [];
          const slotKcal = items.reduce((s, m) => s + m.total_calories, 0);
          return (
            <View key={slot} style={styles.slotGroup}>
              <View style={styles.rowBetween}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {formatMealType(slot)} ({formatNumber(items.length)})
                </Text>
                {!noNumbersMode ? (
                  <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textSecondary }]}>
                    {formatCalories(slotKcal)}
                  </Text>
                ) : null}
              </View>
              {items.map((meal) => (
                <Pressable
                  key={meal.id}
                  testID={`meal-card-${meal.id}`}
                  onPress={() => onOpenMeal?.(meal.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Inspect or edit ${formatMealType(slot)} meal`}
                  style={({ pressed }) => [
                    styles.mealCard,
                    {
                      backgroundColor: palette.surfaceElevated,
                      borderColor: palette.borderSubtle,
                      opacity: pressed ? 0.82 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[TYPE.callout, { color: palette.textPrimary, fontWeight: "600" }]}>
                      {formatMealInputMethod(meal.input_method)} · {formatLocalTime(meal.logged_at)}
                    </Text>
                    {!noNumbersMode ? (
                      <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                        {formatCalories(meal.total_calories)} · {formatGrams(meal.total_protein_g)}{" "}
                        protein
                      </Text>
                    ) : (
                      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                        Tap to view or adjust meal
                      </Text>
                    )}
                  </View>
                  <ChevronRight size={18} color={palette.textMuted} />
                </Pressable>
              ))}
            </View>
          );
        })}
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary, flex: 1 }]}>
            {i18n.t("fuel.bestFitPlan")}
          </Text>
          {onOpenNextMeal ? (
            <SecondaryButton
              compact
              label="What Next?"
              icon={<Sparkles size={15} color={palette.textPrimary} />}
              onPress={onOpenNextMeal}
            />
          ) : null}
        </View>
        {recs.length === 0 ? (
          <EmptyState
            title="No meal suggestions yet"
            description="Log a meal or customize your daily targets to see tailored meal ideas."
            actionLabel="Open Meal Builder"
            onAction={onOpenEditor}
          />
        ) : (
          recs.map((r) => (
            <View key={r.title} style={[styles.recRow, { borderColor: palette.divider }]}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{r.title}</Text>
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                {noNumbersMode
                  ? `Ready in ~${formatNumber(r.prep_minutes)} min`
                  : `${formatCalories(r.calories)} · ${formatGrams(r.protein_g)} protein · ~${formatNumber(r.prep_minutes)} min`}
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
  slotGroup: { gap: SPACING.xs + 2, paddingVertical: 4 },
  mealCard: {
    minHeight: 52,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  recRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
});
