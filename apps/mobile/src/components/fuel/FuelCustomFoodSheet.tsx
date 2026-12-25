import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { CustomFoodDraft } from "@/src/components/fuel/fuelTypes";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const CATEGORIES = ["composite", "grains", "legumes", "dairy", "snacks", "beverages"] as const;

interface FuelCustomFoodSheetProps {
  readonly visible: boolean;
  readonly draft: CustomFoodDraft;
  readonly onChangeDraft: (next: CustomFoodDraft) => void;
  readonly saving: boolean;
  readonly onSubmit: () => void;
  readonly onClose: () => void;
}

export function FuelCustomFoodSheet({
  visible,
  draft,
  onChangeDraft,
  saving,
  onSubmit,
  onClose,
}: FuelCustomFoodSheetProps) {
  const { palette } = useTheme();
  const patch = (fields: Partial<CustomFoodDraft>) => onChangeDraft({ ...draft, ...fields });

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={i18n.t("fuel.createCustomFood")}
      subtitle="Visible to you right away; reviewed before public catalog release"
    >
      <VitalInput
        testID="custom-food-name-input"
        label="Food Name"
        placeholder="e.g. Homemade Millet Dosa"
        value={draft.canonical_name}
        onChangeText={(canonical_name) => patch({ canonical_name })}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {CATEGORIES.map((cat) => {
          const active = draft.category === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => patch({ category: cat })}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Category ${cat}`}
              style={[
                styles.chipPill,
                { backgroundColor: active ? palette.accentCyan : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? "#0A1017" : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {cat.charAt(0).toUpperCase() + cat.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <VitalInput
            label="Serving (g)"
            value={draft.default_serving_g}
            onChangeText={(default_serving_g) => patch({ default_serving_g })}
            keyboardType="numeric"
          />
        </View>
        <View style={styles.gridCol}>
          <VitalInput
            testID="custom-food-kcal-input"
            label="kcal / 100 g"
            value={draft.calories_per_100g}
            onChangeText={(calories_per_100g) => patch({ calories_per_100g })}
            keyboardType="numeric"
          />
        </View>
      </View>

      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <VitalInput
            testID="custom-food-protein-input"
            label="Protein g / 100 g"
            value={draft.protein_g_per_100g}
            onChangeText={(protein_g_per_100g) => patch({ protein_g_per_100g })}
            keyboardType="numeric"
          />
        </View>
        <View style={styles.gridCol}>
          <VitalInput
            testID="custom-food-carbs-input"
            label="Carbs g / 100 g"
            value={draft.carbs_g_per_100g}
            onChangeText={(carbs_g_per_100g) => patch({ carbs_g_per_100g })}
            keyboardType="numeric"
          />
        </View>
      </View>

      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <VitalInput
            testID="custom-food-fat-input"
            label="Fat g / 100 g"
            value={draft.fat_g_per_100g}
            onChangeText={(fat_g_per_100g) => patch({ fat_g_per_100g })}
            keyboardType="numeric"
          />
        </View>
        <View style={styles.gridCol}>
          <VitalInput
            label="Fibre g / 100 g"
            value={draft.fibre_g_per_100g}
            onChangeText={(fibre_g_per_100g) => patch({ fibre_g_per_100g })}
            keyboardType="numeric"
          />
        </View>
      </View>

      <VitalInput
        label="Barcode (optional)"
        placeholder="8–18 digits"
        value={draft.barcode}
        onChangeText={(barcode) => patch({ barcode })}
      />

      <Toggle
        label="Vegetarian"
        value={draft.vegetarian}
        onValueChange={(vegetarian) => patch({ vegetarian })}
      />
      <Toggle
        label="Jain Safe (Allium & Root Free)"
        value={draft.jainSafe}
        onValueChange={(jainSafe) => patch({ jainSafe })}
      />

      <VitalButton
        testID="submit-custom-food-btn"
        label={i18n.t("fuel.createCustomFood")}
        loading={saving}
        onPress={onSubmit}
      />
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", gap: 8 },
  chipPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
  gridRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  gridCol: { flex: 1, minWidth: 130 },
});
