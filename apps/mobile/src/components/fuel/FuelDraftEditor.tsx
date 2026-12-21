import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Minus, Plus, Trash2 } from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type CookingRichness,
  formatCookingRichness,
  formatMealType,
  type MealType,
} from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface DraftMealIngredient {
  readonly food_id: string;
  readonly display_name: string;
  readonly quantity_g: number;
  readonly kcal_per_100g: number;
  readonly protein_per_100g: number;
  readonly fat_per_100g: number;
}

interface FuelDraftEditorProps {
  readonly draftItems: readonly DraftMealIngredient[];
  readonly mealType: Exclude<MealType, "other">;
  readonly onSelectMealType: (value: Exclude<MealType, "other">) => void;
  readonly richness: CookingRichness;
  readonly onSelectRichness: (value: CookingRichness) => void;
  readonly saving: boolean;
  readonly onAdjustWeight: (index: number, deltaG: number) => void;
  readonly onRemoveIngredient: (index: number) => void;
  readonly onSaveMeal: () => void;
}

export function FuelDraftEditor({
  draftItems,
  mealType,
  onSelectMealType,
  richness,
  onSelectRichness,
  saving,
  onAdjustWeight,
  onRemoveIngredient,
  onSaveMeal,
}: FuelDraftEditorProps) {
  const { palette } = useTheme();

  // Matches backend nutrition/calculator.py: 0.90/1.00/1.20 on fat_g, +-9 kcal/g
  const richnessFatMult = richness === "home_light" ? 0.9 : richness === "restaurant_rich" ? 1.2 : 1.0;
  const draftTotals = draftItems.reduce(
    (acc, item) => {
      const f = item.quantity_g / 100;
      const baseFat = item.fat_per_100g * f;
      const adjustedFat = baseFat * richnessFatMult;
      const extraOilKcal = (adjustedFat - baseFat) * 9.0;
      return {
        kcal: acc.kcal + Math.max(0, item.kcal_per_100g * f + extraOilKcal),
        protein: acc.protein + item.protein_per_100g * f,
        fat: acc.fat + Math.max(0, adjustedFat),
      };
    },
    { kcal: 0, protein: 0, fat: 0 }
  );

  return (
    <View style={{ gap: SPACING.sm, marginTop: SPACING.xs }}>
      <Text style={[TYPE.h3, styles.tabular, { color: palette.accentLimeText }]}>
        Live Meal Editor ({formatCalories(draftTotals.kcal)} · {formatGrams(draftTotals.protein)} P ·{" "}
        {formatGrams(draftTotals.fat)} F)
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {(["breakfast", "lunch", "snack", "dinner"] as const).map((mt) => (
          <Pressable
            key={mt}
            onPress={() => onSelectMealType(mt)}
            accessibilityRole="button"
            accessibilityLabel={`Meal type ${formatMealType(mt)}`}
            style={[
              styles.chipPill,
              { backgroundColor: mealType === mt ? palette.accentCyan : palette.surfaceElevated },
            ]}
          >
            <Text
              style={[
                TYPE.caption,
                { color: mealType === mt ? "#0A1017" : palette.textPrimary, fontWeight: "700" },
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
            onPress={() => onSelectRichness(r)}
            accessibilityRole="button"
            accessibilityLabel={`Cooking richness ${formatCookingRichness(r)}`}
            style={[
              styles.chipPill,
              { backgroundColor: richness === r ? palette.accentAI : palette.surfaceElevated },
            ]}
          >
            <Text
              style={[
                TYPE.caption,
                { color: richness === r ? "#0A1017" : palette.textPrimary, fontWeight: "700" },
              ]}
            >
              {formatCookingRichness(r)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {draftItems.map((d, idx) => (
        <View key={`${d.food_id}-${idx}`} style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{d.display_name}</Text>
            <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
              {formatGrams(d.quantity_g, 0)}
            </Text>
          </View>
          <View style={styles.stepRow}>
            <Pressable
              onPress={() => onAdjustWeight(idx, -25)}
              accessibilityRole="button"
              accessibilityLabel={`Decrease ${d.display_name} portion by 25 grams`}
              style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Minus size={14} color={palette.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => onAdjustWeight(idx, 25)}
              accessibilityRole="button"
              accessibilityLabel={`Increase ${d.display_name} portion by 25 grams`}
              style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Plus size={14} color={palette.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => onRemoveIngredient(idx)}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${d.display_name}`}
              style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              <Trash2 size={14} color={palette.error} />
            </Pressable>
          </View>
        </View>
      ))}
      <VitalButton label="Confirm & Save Meal" loading={saving} onPress={onSaveMeal} />
    </View>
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
  chipRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  chipPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
