import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Search } from "lucide-react-native";
import {
  type DraftMealIngredient,
  FuelDraftEditor,
} from "@/src/components/fuel/FuelDraftEditor";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { FoodItem } from "@/src/lib/api";
import type { CookingRichness, MealType } from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export type { DraftMealIngredient };

interface FuelMealEditorTabProps {
  readonly query: string;
  readonly onChangeQuery: (value: string) => void;
  readonly onSearch: () => void;
  readonly searchExecuted: boolean;
  readonly searchResults: readonly FoodItem[];
  readonly draftItems: readonly DraftMealIngredient[];
  readonly mealType: Exclude<MealType, "other">;
  readonly onSelectMealType: (value: Exclude<MealType, "other">) => void;
  readonly richness: CookingRichness;
  readonly onSelectRichness: (value: CookingRichness) => void;
  readonly saving: boolean;
  readonly onAddIngredient: (food: FoodItem) => void;
  readonly onAdjustWeight: (index: number, deltaG: number) => void;
  readonly onRemoveIngredient: (index: number) => void;
  readonly onSaveMeal: () => void;
}

export function FuelMealEditorTab(props: FuelMealEditorTabProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
        Food Search &amp; Ingredient Editor
      </Text>
      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <VitalInput
            placeholder="Search (e.g. dahi, rice, chicken, paneer)..."
            value={props.query}
            onChangeText={props.onChangeQuery}
          />
        </View>
        <VitalButton
          label="Find"
          compact
          icon={<Search size={16} color={palette.accentLimeInk} />}
          onPress={props.onSearch}
        />
      </View>

      {props.searchResults.length === 0 ? (
        <EmptyState
          title={props.searchExecuted ? "No matching foods found" : "Search the nutrition catalog"}
          description={
            props.searchExecuted
              ? "Try a simpler ingredient name such as rice, dal, roti, egg, or paneer."
              : "Search foods above and tap + Add to compose a meal with exact gram controls."
          }
          actionLabel={props.searchExecuted ? "Clear Search" : "Load Staples"}
          onAction={() => {
            if (props.searchExecuted) {
              props.onChangeQuery("");
            } else {
              props.onChangeQuery("rice");
              props.onSearch();
            }
          }}
        />
      ) : (
        props.searchResults.slice(0, 6).map((f) => (
          <View key={f.id} style={[styles.rowBetween, { paddingVertical: 6 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{f.canonical_name}</Text>
              <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
                {formatCalories(f.calories_per_100g)} · {formatGrams(f.protein_g_per_100g)} P / 100 g
              </Text>
            </View>
            <VitalButton
              label="+ Add"
              variant="secondary"
              compact
              onPress={() => props.onAddIngredient(f)}
            />
          </View>
        ))
      )}

      {props.draftItems.length > 0 ? (
        <FuelDraftEditor
          draftItems={props.draftItems}
          mealType={props.mealType}
          onSelectMealType={props.onSelectMealType}
          richness={props.richness}
          onSelectRichness={props.onSelectRichness}
          saving={props.saving}
          onAdjustWeight={props.onAdjustWeight}
          onRemoveIngredient={props.onRemoveIngredient}
          onSaveMeal={props.onSaveMeal}
        />
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
