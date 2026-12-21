import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type CookingRichness,
  formatCookingRichness,
  formatUtensilPreset,
  type UtensilPreset,
} from "@/src/lib/copy";
import { RADII, TYPE } from "@/src/theme/tokens";

const UTENSIL_PRESETS: readonly UtensilPreset[] = ["small_katori", "medium_bowl", "large_bowl"];
const RICHNESS_OPTIONS: readonly CookingRichness[] = ["home_light", "standard", "restaurant_rich"];

interface MealPresetControlsProps {
  readonly utensilPreset: UtensilPreset;
  readonly cookingRichness: CookingRichness;
  readonly onSelectUtensil: (preset: UtensilPreset) => void;
  readonly onSelectRichness: (richness: CookingRichness) => void;
}

export function MealPresetControls({
  utensilPreset,
  cookingRichness,
  onSelectUtensil,
  onSelectRichness,
}: MealPresetControlsProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.wrap}>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>BOWL / UTENSIL PRESET</Text>
      <View style={styles.chipRow}>
        {UTENSIL_PRESETS.map((preset) => {
          const selected = utensilPreset === preset;
          const label = formatUtensilPreset(preset);
          return (
            <Pressable
              key={preset}
              onPress={() => onSelectUtensil(preset)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`Utensil preset ${label}`}
              style={[
                styles.presetPill,
                {
                  backgroundColor: selected ? palette.accentCyanSoft : palette.surfaceElevated,
                  borderColor: selected ? palette.accentCyan : palette.borderSubtle,
                },
              ]}
            >
              <Text style={[TYPE.caption, { color: palette.textPrimary }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>COOKING RICHNESS</Text>
      <View style={styles.chipRow}>
        {RICHNESS_OPTIONS.map((opt) => {
          const selected = cookingRichness === opt;
          const label = formatCookingRichness(opt);
          return (
            <Pressable
              key={opt}
              onPress={() => onSelectRichness(opt)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`Cooking richness ${label}`}
              style={[
                styles.presetPill,
                {
                  backgroundColor: selected ? palette.accentAISoft : palette.surfaceElevated,
                  borderColor: selected ? palette.accentAI : palette.borderSubtle,
                },
              ]}
            >
              <Text style={[TYPE.caption, { color: palette.textPrimary }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  presetPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
