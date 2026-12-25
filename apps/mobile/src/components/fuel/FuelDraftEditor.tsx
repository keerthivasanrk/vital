import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { FuelDraftItemRow } from "@/src/components/fuel/FuelDraftItemRow";
import { FuelMealShareControls } from "@/src/components/fuel/FuelMealShareControls";
import type { DraftBuilderItem } from "@/src/components/fuel/fuelTypes";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type CookingRichness,
  type FoodUnit,
  formatCookingRichness,
  formatMealType,
  type MealType,
} from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import type { DraftMealTotalsResult } from "@/src/lib/mealBuilderMath";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export type { DraftBuilderItem };

interface FuelDraftEditorProps {
  readonly draftItems: readonly DraftBuilderItem[];
  readonly draftTotals: DraftMealTotalsResult;
  readonly mealType: Exclude<MealType, "other">;
  readonly onSelectMealType: (value: Exclude<MealType, "other">) => void;
  readonly richness: CookingRichness;
  readonly onSelectRichness: (value: CookingRichness) => void;
  readonly sharedServings: number;
  readonly onChangeSharedServings: (next: number) => void;
  readonly consumedFraction: number;
  readonly onChangeConsumedFraction: (next: number) => void;
  readonly isFastingDay: boolean;
  readonly onToggleFastingDay: (next: boolean) => void;
  readonly noNumbersMode?: boolean;
  readonly saving: boolean;
  readonly onSelectUnit: (index: number, unit: FoodUnit) => void;
  readonly onAdjustAmount: (index: number, delta: number) => void;
  readonly onAdjustOil: (index: number, deltaOil: number) => void;
  readonly onRemoveIngredient: (index: number) => void;
  readonly onSaveMeal: () => void;
}

export function FuelDraftEditor(props: FuelDraftEditorProps) {
  const { palette } = useTheme();
  const { draftTotals, noNumbersMode = false } = props;

  return (
    <View style={{ gap: SPACING.md, marginTop: SPACING.xs }}>
      {noNumbersMode ? (
        <Text style={[TYPE.h3, { color: palette.accentLimeText }]}>
          {i18n.t("fuel.mealBuilderTitle")} · Ready to Log
        </Text>
      ) : (
        <Text style={[TYPE.h3, TABULAR_NUMS, { color: palette.accentLimeText }]}>
          Preview: {formatCalories(draftTotals.total_calories)} ·{" "}
          {formatGrams(draftTotals.total_protein_g)} P · {formatGrams(draftTotals.total_carbs_g)} C
          · {formatGrams(draftTotals.total_fat_g)} F
        </Text>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {(["breakfast", "lunch", "snack", "dinner"] as const).map((mt) => (
          <Pressable
            key={mt}
            onPress={() => props.onSelectMealType(mt)}
            accessibilityRole="button"
            accessibilityState={{ selected: props.mealType === mt }}
            accessibilityLabel={`Meal type ${formatMealType(mt)}`}
            style={[
              styles.chipPill,
              {
                backgroundColor:
                  props.mealType === mt ? palette.accentCyan : palette.surfaceElevated,
              },
            ]}
          >
            <Text
              style={[
                TYPE.caption,
                {
                  color: props.mealType === mt ? "#0A1017" : palette.textPrimary,
                  fontWeight: "700",
                },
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
            accessibilityLabel={`Cooking richness ${formatCookingRichness(r)}`}
            style={[
              styles.chipPill,
              {
                backgroundColor: props.richness === r ? palette.accentAI : palette.surfaceElevated,
              },
            ]}
          >
            <Text
              style={[
                TYPE.caption,
                {
                  color: props.richness === r ? "#0A1017" : palette.textPrimary,
                  fontWeight: "700",
                },
              ]}
            >
              {formatCookingRichness(r)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <FuelMealShareControls
        sharedServings={props.sharedServings}
        onChangeSharedServings={props.onChangeSharedServings}
        consumedFraction={props.consumedFraction}
        onChangeConsumedFraction={props.onChangeConsumedFraction}
        isFastingDay={props.isFastingDay}
        onToggleFastingDay={props.onToggleFastingDay}
      />

      {props.draftItems.map((item, idx) => (
        <FuelDraftItemRow
          key={item.id}
          item={item}
          computed={draftTotals.items[idx]}
          noNumbersMode={noNumbersMode}
          onSelectUnit={(u) => props.onSelectUnit(idx, u)}
          onAdjustAmount={(delta) => props.onAdjustAmount(idx, delta)}
          onAdjustOil={(deltaOil) => props.onAdjustOil(idx, deltaOil)}
          onRemove={() => props.onRemoveIngredient(idx)}
        />
      ))}

      <VitalButton
        testID="save-meal-builder-btn"
        label={i18n.t("fuel.saveMeal")}
        loading={props.saving}
        onPress={props.onSaveMeal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  chipPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
});
