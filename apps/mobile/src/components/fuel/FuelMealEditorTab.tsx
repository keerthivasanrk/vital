import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Flag, PlusCircle, Search, Utensils } from "lucide-react-native";
import { type DraftBuilderItem, FuelDraftEditor } from "@/src/components/fuel/FuelDraftEditor";
import { DIETARY_FILTERS, type DietaryFilterId } from "@/src/components/fuel/fuelTypes";
import { Badge } from "@/src/components/ui/Badge";
import { SecondaryButton } from "@/src/components/ui/Button";
import { Chip } from "@/src/components/ui/Chip";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { SearchBar } from "@/src/components/ui/SearchBar";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { OfflineFoodEntry } from "@/src/lib/api";
import type { CookingRichness, FoodUnit, MealType } from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import type { DraftMealTotalsResult } from "@/src/lib/mealBuilderMath";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelMealEditorTabProps {
  readonly query: string;
  readonly onChangeQuery: (value: string) => void;
  readonly onSearchOnline: () => void;
  readonly onlineSearching: boolean;
  readonly onlineExecuted: boolean;
  readonly dietaryFilter: DietaryFilterId;
  readonly onSelectDietaryFilter: (filter: DietaryFilterId) => void;
  readonly offlineCatalogCount: number;
  readonly searchResults: readonly OfflineFoodEntry[];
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
  readonly onAddIngredient: (food: OfflineFoodEntry) => void;
  readonly onSelectUnit: (index: number, unit: FoodUnit) => void;
  readonly onAdjustAmount: (index: number, delta: number) => void;
  readonly onAdjustOil: (index: number, deltaOil: number) => void;
  readonly onRemoveIngredient: (index: number) => void;
  readonly onSaveMeal: () => void;
  readonly onReportFoodError: (foodId: string, name: string) => void;
  readonly onOpenCustomFood: () => void;
  readonly onOpenUtensils: () => void;
}

export function FuelMealEditorTab(props: FuelMealEditorTabProps) {
  const { palette } = useTheme();
  const { noNumbersMode = false } = props;

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.rowBetween}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {i18n.t("fuel.mealBuilderTitle")}
        </Text>
        {props.offlineCatalogCount > 0 ? (
          <Badge
            tone="lime"
            label={i18n.t("fuel.offlineCatalogReady", { count: props.offlineCatalogCount })}
          />
        ) : null}
      </View>

      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <SearchBar
            testID="fuel-search-input"
            value={props.query}
            onChangeText={props.onChangeQuery}
            onSubmit={props.onSearchOnline}
            placeholder="Search (e.g. dahi, thayir, roti, paneer)..."
            loading={props.onlineSearching}
          />
        </View>
        <VitalButton
          label="Online"
          compact
          icon={<Search size={16} color={palette.accentLimeInk} />}
          onPress={props.onSearchOnline}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {DIETARY_FILTERS.map((f) => (
          <Chip
            key={f.id}
            testID={`fuel-filter-${f.id}`}
            label={f.label}
            selected={props.dietaryFilter === f.id}
            onPress={() => props.onSelectDietaryFilter(f.id)}
          />
        ))}
      </ScrollView>

      <View style={styles.toolsRow}>
        <SecondaryButton
          compact
          label={i18n.t("fuel.createCustomFood")}
          icon={<PlusCircle size={15} color={palette.textPrimary} />}
          onPress={props.onOpenCustomFood}
        />
        <SecondaryButton
          compact
          label={i18n.t("fuel.myBowlsTitle")}
          icon={<Utensils size={15} color={palette.textPrimary} />}
          onPress={props.onOpenUtensils}
        />
      </View>

      {props.searchResults.length === 0 ? (
        <EmptyState
          title={props.onlineExecuted ? "No matching foods found" : "Search local or online catalog"}
          description="Type above for instant offline filtering (<100 ms), tap Online to query the server, or add a Custom Food."
          actionLabel={props.query ? "Clear Search" : "Search Online"}
          onAction={() => (props.query ? props.onChangeQuery("") : props.onSearchOnline())}
        />
      ) : (
        props.searchResults.slice(0, 8).map((f) => {
          const isOff = f.source_code === "OPEN_FOOD_FACTS";
          return (
            <View key={f.id} style={[styles.foodRow, { borderColor: palette.divider }]}>
              <View style={{ flex: 1, minWidth: 160, gap: 2 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {f.canonical_name}
                </Text>
                {!noNumbersMode ? (
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                    {formatCalories(f.calories_per_100g)} · {formatGrams(f.protein_g_per_100g)} P /
                    100 g
                  </Text>
                ) : null}
                {isOff || f.source_attribution ? (
                  <Text style={[TYPE.caption, { color: palette.textMuted }]}>
                    {f.source_attribution ||
                      "Contains data from Open Food Facts, available under the Open Database License (ODbL)."}
                  </Text>
                ) : null}
              </View>
              <View style={styles.foodActions}>
                <Pressable
                  onPress={() => props.onReportFoodError(f.id, f.canonical_name)}
                  accessibilityRole="button"
                  accessibilityLabel={`${i18n.t("fuel.reportError")} for ${f.canonical_name}`}
                  style={[styles.reportBtn, { backgroundColor: palette.surfaceElevated }]}
                >
                  <Flag size={15} color={palette.textSecondary} />
                </Pressable>
                <VitalButton
                  label="+ Add"
                  variant="secondary"
                  compact
                  onPress={() => props.onAddIngredient(f)}
                />
              </View>
            </View>
          );
        })
      )}

      {props.draftItems.length > 0 ? (
        <FuelDraftEditor
          draftItems={props.draftItems}
          draftTotals={props.draftTotals}
          mealType={props.mealType}
          onSelectMealType={props.onSelectMealType}
          richness={props.richness}
          onSelectRichness={props.onSelectRichness}
          sharedServings={props.sharedServings}
          onChangeSharedServings={props.onChangeSharedServings}
          consumedFraction={props.consumedFraction}
          onChangeConsumedFraction={props.onChangeConsumedFraction}
          isFastingDay={props.isFastingDay}
          onToggleFastingDay={props.onToggleFastingDay}
          noNumbersMode={noNumbersMode}
          saving={props.saving}
          onSelectUnit={props.onSelectUnit}
          onAdjustAmount={props.onAdjustAmount}
          onAdjustOil={props.onAdjustOil}
          onRemoveIngredient={props.onRemoveIngredient}
          onSaveMeal={props.onSaveMeal}
        />
      ) : null}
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
  searchRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  filterRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  toolsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  foodRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  foodActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  reportBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
