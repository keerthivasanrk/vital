import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Minus, Plus } from "lucide-react-native";
import { CONSUMED_FRACTION_OPTIONS } from "@/src/components/fuel/fuelTypes";
import { Badge } from "@/src/components/ui/Badge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { MealDetailResponse } from "@/src/lib/api";
import {
  type CookingRichness,
  formatCookingRichness,
  formatMealInputMethod,
  formatMealType,
  type MealType,
} from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { formatLocalTime } from "@/src/lib/timezone";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelMealDetailMetaCardProps {
  readonly meal: MealDetailResponse;
  readonly noNumbersMode: boolean;
  readonly mealType: MealType;
  readonly onSelectMealType: (val: MealType) => void;
  readonly richness: CookingRichness;
  readonly onSelectRichness: (val: CookingRichness) => void;
  readonly sharedServings: number;
  readonly onChangeSharedServings: (next: number) => void;
  readonly consumedFraction: number;
  readonly onChangeConsumedFraction: (next: number) => void;
}

export function FuelMealDetailMetaCard(props: FuelMealDetailMetaCardProps) {
  const { palette } = useTheme();
  const { meal, noNumbersMode } = props;

  return (
    <>
      <VitalSurface elevated style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
            {formatMealType(props.mealType)}
          </Text>
          <Badge tone="cyan" label={formatMealInputMethod(meal.input_method)} />
        </View>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          Logged at {formatLocalTime(meal.logged_at)} · {formatCookingRichness(props.richness)}
        </Text>
        {!noNumbersMode ? (
          <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
            {formatCalories(meal.total_calories)} · {formatGrams(meal.total_protein_g)} P ·{" "}
            {formatGrams(meal.total_carbs_g)} C · {formatGrams(meal.total_fat_g)} F
          </Text>
        ) : null}
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.md }}>
        <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Meal Slot &amp; Richness</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(["breakfast", "lunch", "snack", "dinner", "other"] as const).map((mt) => (
            <Pressable
              key={mt}
              onPress={() => props.onSelectMealType(mt)}
              accessibilityRole="button"
              accessibilityState={{ selected: props.mealType === mt }}
              accessibilityLabel={`Set meal type ${formatMealType(mt)}`}
              style={[
                styles.chipPill,
                { backgroundColor: props.mealType === mt ? palette.accentCyan : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: props.mealType === mt ? "#0A1017" : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {formatMealType(mt)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(["home_light", "standard", "restaurant_rich"] as const).map((r) => (
            <Pressable
              key={r}
              onPress={() => props.onSelectRichness(r)}
              accessibilityRole="button"
              accessibilityState={{ selected: props.richness === r }}
              accessibilityLabel={`Set cooking richness ${formatCookingRichness(r)}`}
              style={[
                styles.chipPill,
                { backgroundColor: props.richness === r ? palette.accentAI : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: props.richness === r ? "#0A1017" : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {formatCookingRichness(r)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.rowBetween}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {i18n.t("fuel.sharedServingsLabel")}
          </Text>
          <View style={styles.stepperRow}>
            <Pressable
              onPress={() => props.onChangeSharedServings(Math.max(1, props.sharedServings - 1))}
              accessibilityRole="button"
              accessibilityLabel="Decrease shared servings"
              style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Minus size={14} color={palette.textPrimary} />
            </Pressable>
            <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {props.sharedServings}
            </Text>
            <Pressable
              onPress={() => props.onChangeSharedServings(Math.min(20, props.sharedServings + 1))}
              accessibilityRole="button"
              accessibilityLabel="Increase shared servings"
              style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Plus size={14} color={palette.textPrimary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.rowBetween}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {i18n.t("fuel.consumedFractionLabel")}
          </Text>
          <View style={styles.chipRow}>
            {CONSUMED_FRACTION_OPTIONS.map((opt) => {
              const active = Math.abs(props.consumedFraction - opt.value) < 0.01;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => props.onChangeConsumedFraction(opt.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Portion share ${opt.label}`}
                  style={[
                    styles.chipPill,
                    { backgroundColor: active ? palette.accentLime : palette.surfaceElevated },
                  ]}
                >
                  <Text
                    style={[
                      TYPE.caption,
                      {
                        color: active ? palette.accentLimeInk : palette.textPrimary,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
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
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chipPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
  stepperRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
