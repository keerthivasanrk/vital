import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ArrowLeftRight } from "lucide-react-native";
import { SecondaryButton } from "@/src/components/ui/Button";
import { SearchBar } from "@/src/components/ui/SearchBar";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import type { MealPlanItem, MealPlanSwapInput, OfflineFoodEntry } from "@/src/lib/api";
import { formatMealType } from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelMealSwapSheetProps {
  readonly targetItem: MealPlanItem | null;
  readonly results: readonly OfflineFoodEntry[];
  readonly searching: boolean;
  readonly swapping: boolean;
  readonly noNumbersMode: boolean;
  readonly onSearch: (query: string) => void;
  readonly onSwap: (payload: MealPlanSwapInput) => void;
  readonly onClose: () => void;
}

interface SwapBodyProps {
  readonly targetItem: MealPlanItem;
  readonly results: readonly OfflineFoodEntry[];
  readonly searching: boolean;
  readonly swapping: boolean;
  readonly noNumbersMode: boolean;
  readonly onSearch: (query: string) => void;
  readonly onSwap: (payload: MealPlanSwapInput) => void;
}

function FuelMealSwapBody({
  targetItem,
  results,
  searching,
  swapping,
  noNumbersMode,
  onSearch,
  onSwap,
}: SwapBodyProps) {
  const { palette } = useTheme();
  const [query, setQuery] = useState("");

  useEffect(() => {
    onSearch("");
  }, [onSearch, targetItem.id]);

  return (
    <>
      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <SearchBar
            testID="swap-search-input"
            value={query}
            onChangeText={setQuery}
            onSubmit={() => onSearch(query)}
            placeholder="Search replacement dish or food..."
            loading={searching}
          />
        </View>
        <VitalButton
          testID="swap-search-btn"
          compact
          label="Search"
          onPress={() => onSearch(query)}
        />
      </View>

      <SecondaryButton
        testID="swap-auto-btn"
        compact
        label="Auto Best-Fit Replacement"
        loading={swapping}
        icon={<ArrowLeftRight size={15} color={palette.textPrimary} />}
        onPress={() => onSwap({ item_id: targetItem.id })}
      />

      {results.slice(0, 8).map((food) => (
        <View
          key={food.id}
          style={[styles.foodRow, { backgroundColor: palette.surfaceElevated }]}
        >
          <View style={{ flex: 1, minWidth: 150, gap: 2 }}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {food.canonical_name}
            </Text>
            {!noNumbersMode ? (
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                {formatCalories(food.calories_per_100g)} · {formatGrams(food.protein_g_per_100g)} P /
                100 g
              </Text>
            ) : null}
          </View>
          <VitalButton
            testID={`swap-select-${food.id}`}
            compact
            label="Select"
            loading={swapping}
            onPress={() => onSwap({ item_id: targetItem.id, replacement_food_id: food.id })}
          />
        </View>
      ))}
    </>
  );
}

export function FuelMealSwapSheet(props: FuelMealSwapSheetProps) {
  const { targetItem, onClose } = props;
  return (
    <VitalBottomSheet
      visible={Boolean(targetItem)}
      onClose={onClose}
      title={i18n.t("fuel.swapMeal")}
      subtitle={
        targetItem
          ? `Day ${targetItem.day_index + 1} · ${formatMealType(targetItem.slot)} — ${targetItem.title}`
          : undefined
      }
    >
      {targetItem ? (
        <FuelMealSwapBody
          key={targetItem.id}
          targetItem={targetItem}
          results={props.results}
          searching={props.searching}
          swapping={props.swapping}
          noNumbersMode={props.noNumbersMode}
          onSearch={props.onSearch}
          onSwap={props.onSwap}
        />
      ) : null}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  foodRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
});
