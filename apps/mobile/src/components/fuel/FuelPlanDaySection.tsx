import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ArrowLeftRight, Sparkles } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { SecondaryButton } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { MealPlanItem, MealPlanResponse } from "@/src/lib/api";
import { formatDietaryPattern, formatMealType } from "@/src/lib/copy";
import { formatCalories, formatGrams, formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelPlanDaySectionProps {
  readonly plan: MealPlanResponse | null;
  readonly selectedDay: number;
  readonly noNumbersMode: boolean;
  readonly onSelectDay: (dayIndex: number) => void;
  readonly onOpenGenerate: () => void;
  readonly onOpenSwap: (item: MealPlanItem) => void;
}

const DAY_INDICES = [0, 1, 2, 3, 4, 5, 6] as const;

export function FuelPlanDaySection({
  plan,
  selectedDay,
  noNumbersMode,
  onSelectDay,
  onOpenGenerate,
  onOpenSwap,
}: FuelPlanDaySectionProps) {
  const { palette } = useTheme();
  const dayItems = (plan?.items ?? []).filter((item) => item.day_index === selectedDay);

  return (
    <VitalSurface elevated style={{ gap: SPACING.md }}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
            {i18n.t("fuel.bestFitPlan")}
          </Text>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>
            {i18n.t("fuel.weeklyPlanTitle")}
          </Text>
        </View>
        <VitalButton
          testID="open-generate-plan-btn"
          compact
          label="Generate 7-Day Plan"
          icon={<Sparkles size={15} color={palette.accentLimeInk} />}
          onPress={onOpenGenerate}
        />
      </View>

      {plan ? (
        <>
          <View style={styles.pillRow}>
            {plan.dietary_pattern ? (
              <Badge
                testID="plan-dietary-badge"
                tone="lime"
                label={formatDietaryPattern(plan.dietary_pattern)}
              />
            ) : null}
            <Badge
              testID="plan-prep-badge"
              tone="cyan"
              label={`Max ${formatNumber(plan.max_prep_minutes)} min prep`}
            />
            {plan.budget_inr_per_day ? (
              <Badge
                tone="neutral"
                label={`INR ${formatNumber(plan.budget_inr_per_day)} / day`}
              />
            ) : null}
            <Badge
              tone="neutral"
              label={`Week ${i18n.t("fuel.estimatedCost", {
                amount: formatNumber(plan.total_estimated_cost_inr),
              })}`}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dayRow}
          >
            {DAY_INDICES.map((dayIdx) => {
              const active = selectedDay === dayIdx;
              const label = `Day ${dayIdx + 1}`;
              return (
                <Pressable
                  key={dayIdx}
                  testID={`plan-day-${dayIdx + 1}`}
                  onPress={() => onSelectDay(dayIdx)}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.dayPill,
                    {
                      backgroundColor: active ? palette.accentLime : palette.surface,
                      borderColor: active ? palette.accentLimeText : palette.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPE.caption,
                      TABULAR_NUMS,
                      {
                        color: active ? palette.accentLimeInk : palette.textPrimary,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={{ gap: SPACING.sm }}>
            {dayItems.map((item) => (
              <View
                key={item.id}
                testID={`plan-item-${item.id}`}
                style={[styles.slotCard, { backgroundColor: palette.surface }]}
              >
                <View style={styles.slotHeader}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[TYPE.caption, { color: palette.accentCyan, fontWeight: "700" }]}>
                      {formatMealType(item.slot)}
                    </Text>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                      {item.title}
                    </Text>
                  </View>
                  <SecondaryButton
                    testID={`plan-swap-btn-${item.id}`}
                    compact
                    label="Swap"
                    accessibilityLabel={`Swap ${item.title}`}
                    icon={<ArrowLeftRight size={14} color={palette.textPrimary} />}
                    onPress={() => onOpenSwap(item)}
                  />
                </View>

                <View style={styles.metaRow}>
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                    ~{formatNumber(item.prep_minutes)} min ·{" "}
                    {i18n.t("fuel.estimatedCost", {
                      amount: formatNumber(item.estimated_cost_inr),
                    })}
                  </Text>
                  {!noNumbersMode ? (
                    <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textMuted }]}>
                      {formatCalories(item.calories)} · {formatGrams(item.protein_g)} P
                    </Text>
                  ) : null}
                </View>

                {item.swapped_from ? (
                  <Badge
                    testID={`plan-swapped-badge-${item.id}`}
                    tone="info"
                    label={`Swapped from ${item.swapped_from}`}
                  />
                ) : null}
              </View>
            ))}
          </View>
        </>
      ) : (
        <EmptyState
          title="No weekly meal plan yet"
          description="Generate a 7-day plan tailored to your dietary preferences, prep time, and daily budget."
          actionLabel="Generate 7-Day Plan"
          onAction={onOpenGenerate}
        />
      )}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.xs + 2,
  },
  dayRow: {
    flexDirection: "row",
    gap: SPACING.xs + 2,
    paddingVertical: 2,
  },
  dayPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  slotCard: {
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  slotHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
});
