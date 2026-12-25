import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Minus, Plus, Trash2 } from "lucide-react-native";
import { BUILDER_UNITS, type DraftBuilderItem } from "@/src/components/fuel/fuelTypes";
import { useTheme } from "@/src/context/ThemeContext";
import { type FoodUnit, formatFoodUnit } from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import type { ComputedMealItemNutrition } from "@/src/lib/mealBuilderMath";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelDraftItemRowProps {
  readonly item: DraftBuilderItem;
  readonly computed: ComputedMealItemNutrition | undefined;
  readonly noNumbersMode: boolean;
  readonly onSelectUnit: (unit: FoodUnit) => void;
  readonly onAdjustAmount: (delta: number) => void;
  readonly onAdjustOil: (deltaOil: number) => void;
  readonly onRemove: () => void;
}

export function FuelDraftItemRow({
  item,
  computed,
  noNumbersMode,
  onSelectUnit,
  onAdjustAmount,
  onAdjustOil,
  onRemove,
}: FuelDraftItemRowProps) {
  const { palette } = useTheme();
  const isGrams = item.unit === "grams";
  const portionGrams = computed?.quantity_g ?? item.quantity_g;
  const kcal = computed?.calories ?? 0;
  const prot = computed?.protein_g ?? 0;

  return (
    <View style={[styles.card, { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle }]}>
      <View style={styles.topRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{item.display_name}</Text>
          {noNumbersMode ? (
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              {isGrams ? "Custom portion" : `${item.serving_count} × ${formatFoodUnit(item.unit)}`}
            </Text>
          ) : (
            <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
              {isGrams
                ? formatGrams(portionGrams, 0)
                : `${item.serving_count} × ${formatFoodUnit(item.unit)} (${formatGrams(portionGrams, 0)})`}{" "}
              · {formatCalories(kcal)} · {formatGrams(prot)} P
            </Text>
          )}
        </View>
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.display_name}`}
          style={[styles.iconBtn, { backgroundColor: palette.surface }]}
        >
          <Trash2 size={16} color={palette.errorText} />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.unitRow}>
        {BUILDER_UNITS.map((u) => {
          const active = item.unit === u;
          return (
            <Pressable
              key={u}
              onPress={() => onSelectUnit(u)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Use ${formatFoodUnit(u)} for ${item.display_name}`}
              style={[
                styles.unitPill,
                {
                  backgroundColor: active ? palette.accentCyanSoft : palette.surface,
                  borderColor: active ? palette.accentCyan : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: palette.textPrimary, fontWeight: active ? "700" : "500" },
                ]}
              >
                {formatFoodUnit(u)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.controlsRow}>
        <View style={styles.stepperGroup}>
          <Pressable
            onPress={() => onAdjustAmount(-25)}
            accessibilityRole="button"
            accessibilityLabel={`Decrease ${item.display_name} quantity`}
            style={[styles.iconBtn, { backgroundColor: palette.surface }]}
          >
            <Minus size={14} color={palette.textPrimary} />
          </Pressable>
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textPrimary, fontWeight: "700" }]}>
            {isGrams ? formatGrams(item.quantity_g, 0) : `${item.serving_count}`}
          </Text>
          <Pressable
            onPress={() => onAdjustAmount(25)}
            accessibilityRole="button"
            accessibilityLabel={`Increase ${item.display_name} quantity`}
            style={[styles.iconBtn, { backgroundColor: palette.surface }]}
          >
            <Plus size={14} color={palette.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.stepperGroup}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {i18n.t("fuel.addedOilLabel")}:
          </Text>
          <Pressable
            onPress={() => onAdjustOil(-2.5)}
            accessibilityRole="button"
            accessibilityLabel={`Decrease added oil for ${item.display_name}`}
            style={[styles.iconBtn, { backgroundColor: palette.surface }]}
          >
            <Minus size={14} color={palette.textPrimary} />
          </Pressable>
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textPrimary, fontWeight: "700" }]}>
            {noNumbersMode ? (item.added_oil_g > 0 ? "Added" : "None") : formatGrams(item.added_oil_g)}
          </Text>
          <Pressable
            onPress={() => onAdjustOil(2.5)}
            accessibilityRole="button"
            accessibilityLabel={`Increase added oil for ${item.display_name}`}
            style={[styles.iconBtn, { backgroundColor: palette.surface }]}
          >
            <Plus size={14} color={palette.textPrimary} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  topRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  unitRow: { flexDirection: "row", gap: 6, paddingVertical: 2 },
  unitPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  controlsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  stepperGroup: { flexDirection: "row", alignItems: "center", gap: 6 },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
