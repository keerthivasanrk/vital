import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Minus, Plus } from "lucide-react-native";
import { CONSUMED_FRACTION_OPTIONS } from "@/src/components/fuel/fuelTypes";
import { Toggle } from "@/src/components/ui/Toggle";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelMealShareControlsProps {
  readonly sharedServings: number;
  readonly onChangeSharedServings: (next: number) => void;
  readonly consumedFraction: number;
  readonly onChangeConsumedFraction: (next: number) => void;
  readonly isFastingDay: boolean;
  readonly onToggleFastingDay: (next: boolean) => void;
}

export function FuelMealShareControls({
  sharedServings,
  onChangeSharedServings,
  consumedFraction,
  onChangeConsumedFraction,
  isFastingDay,
  onToggleFastingDay,
}: FuelMealShareControlsProps) {
  const { palette } = useTheme();

  return (
    <>
      <View style={[styles.shareBox, { backgroundColor: palette.surfaceElevated }]}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {i18n.t("fuel.sharedServingsLabel")}
          </Text>
          <View style={styles.stepperRow}>
            <Pressable
              onPress={() => onChangeSharedServings(Math.max(1, sharedServings - 1))}
              accessibilityRole="button"
              accessibilityLabel="Decrease shared pot servings"
              style={[styles.stepBtn, { backgroundColor: palette.surface }]}
            >
              <Minus size={14} color={palette.textPrimary} />
            </Pressable>
            <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {sharedServings}
            </Text>
            <Pressable
              onPress={() => onChangeSharedServings(Math.min(20, sharedServings + 1))}
              accessibilityRole="button"
              accessibilityLabel="Increase shared pot servings"
              style={[styles.stepBtn, { backgroundColor: palette.surface }]}
            >
              <Plus size={14} color={palette.textPrimary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.rowBetween}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {i18n.t("fuel.consumedFractionLabel")}
          </Text>
          <View style={styles.fractionRow}>
            {CONSUMED_FRACTION_OPTIONS.map((opt) => {
              const active = Math.abs(consumedFraction - opt.value) < 0.01;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => onChangeConsumedFraction(opt.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Portion share ${opt.label}`}
                  style={[
                    styles.fractionPill,
                    { backgroundColor: active ? palette.accentLime : palette.surface },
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
      </View>

      <Toggle
        label="Fasting Day Meal"
        subtitle="Tags today's intake for fasting-aware suggestions"
        value={isFastingDay}
        onValueChange={onToggleFastingDay}
      />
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
  shareBox: { borderRadius: RADII.md, padding: SPACING.md, gap: SPACING.sm },
  stepperRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  fractionRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  fractionPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
