import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Flag, Minus, Plus } from "lucide-react-native";
import type { EditableMealItem } from "@/src/components/fuel/useMealDetailState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatGrams } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelMealDetailItemsCardProps {
  readonly items: readonly EditableMealItem[];
  readonly currentScale: number;
  readonly noNumbersMode: boolean;
  readonly onAdjustGrams: (idx: number, deltaG: number) => void;
  readonly onAdjustOil: (idx: number, deltaOil: number) => void;
  readonly onReportError: (foodId: string, name: string) => void;
}

export function FuelMealDetailItemsCard({
  items,
  currentScale,
  noNumbersMode,
  onAdjustGrams,
  onAdjustOil,
  onReportError,
}: FuelMealDetailItemsCardProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Ingredients</Text>
      {items.map((item, idx) => (
        <View key={item.id} style={[styles.itemBox, { borderColor: palette.divider }]}>
          <View style={styles.rowBetween}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
              {item.display_name}
            </Text>
            {item.food_id ? (
              <Pressable
                testID={`report-ingredient-${idx}`}
                onPress={() => onReportError(item.food_id!, item.display_name)}
                accessibilityRole="button"
                accessibilityLabel={`${i18n.t("fuel.reportError")} for ${item.display_name}`}
                style={[styles.reportPill, { backgroundColor: palette.surfaceElevated }]}
              >
                <Flag size={14} color={palette.textSecondary} />
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {i18n.t("fuel.reportError")}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.rowBetween}>
            <View style={styles.stepperRow}>
              <Pressable
                onPress={() => onAdjustGrams(idx, -25)}
                accessibilityRole="button"
                accessibilityLabel={`Decrease ${item.display_name} by 25 grams`}
                style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Minus size={14} color={palette.textPrimary} />
              </Pressable>
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textPrimary }]}>
                {noNumbersMode ? "Portion" : formatGrams(item.pot_quantity_g * currentScale, 0)}
              </Text>
              <Pressable
                onPress={() => onAdjustGrams(idx, 25)}
                accessibilityRole="button"
                accessibilityLabel={`Increase ${item.display_name} by 25 grams`}
                style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Plus size={14} color={palette.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.stepperRow}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Oil:</Text>
              <Pressable
                onPress={() => onAdjustOil(idx, -2.5)}
                accessibilityRole="button"
                accessibilityLabel={`Decrease added oil for ${item.display_name}`}
                style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Minus size={14} color={palette.textPrimary} />
              </Pressable>
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textPrimary }]}>
                {noNumbersMode
                  ? item.pot_added_oil_g > 0 ? "Added" : "None"
                  : formatGrams(item.pot_added_oil_g * currentScale)}
              </Text>
              <Pressable
                onPress={() => onAdjustOil(idx, 2.5)}
                accessibilityRole="button"
                accessibilityLabel={`Increase added oil for ${item.display_name}`}
                style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Plus size={14} color={palette.textPrimary} />
              </Pressable>
            </View>
          </View>
        </View>
      ))}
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
  stepperRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  itemBox: {
    paddingVertical: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: SPACING.sm,
  },
  reportPill: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
});
