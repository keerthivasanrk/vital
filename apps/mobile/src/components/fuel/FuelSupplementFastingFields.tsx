import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Banner } from "@/src/components/ui/Banner";
import { Chip } from "@/src/components/ui/Chip";
import { VitalInput } from "@/src/components/ui/VitalInput";
import type { FastingMode, SupplementEntryKind } from "@/src/lib/copy";
import { formatFastingMode } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { SPACING } from "@/src/theme/tokens";

export type SupplementNutrientKey =
  | "iron_mg"
  | "vitamin_d_iu"
  | "calcium_mg"
  | "zinc_mg"
  | "magnesium_mg";

export const SUPPLEMENT_NUTRIENTS: readonly {
  readonly key: SupplementNutrientKey;
  readonly label: string;
  readonly defaultName: string;
  readonly unit: string;
}[] = [
  { key: "iron_mg", label: "Iron (mg)", defaultName: "Iron", unit: "mg" },
  { key: "vitamin_d_iu", label: "Vitamin D (IU)", defaultName: "Vitamin D", unit: "IU" },
  { key: "calcium_mg", label: "Calcium (mg)", defaultName: "Calcium", unit: "mg" },
  { key: "zinc_mg", label: "Zinc (mg)", defaultName: "Zinc", unit: "mg" },
  { key: "magnesium_mg", label: "Magnesium (mg)", defaultName: "Magnesium", unit: "mg" },
];

const FASTING_OPTIONS: readonly Exclude<FastingMode, "custom">[] = [
  "Navratri",
  "Ramadan",
  "Ekadashi",
  "Intermittent",
];

interface FuelSupplementFastingFieldsProps {
  readonly kind: SupplementEntryKind;
  readonly nutrientKey: SupplementNutrientKey;
  readonly onSelectNutrient: (key: SupplementNutrientKey) => void;
  readonly suppName: string;
  readonly onChangeSuppName: (text: string) => void;
  readonly suppDose: string;
  readonly onChangeSuppDose: (text: string) => void;
  readonly fastingMode: Exclude<FastingMode, "custom">;
  readonly onSelectFastingMode: (mode: Exclude<FastingMode, "custom">) => void;
  readonly drinkName: string;
  readonly onChangeDrinkName: (text: string) => void;
  readonly drinkVolumeMl: string;
  readonly onChangeDrinkVolumeMl: (text: string) => void;
  readonly drinkAbvPct: string;
  readonly onChangeDrinkAbvPct: (text: string) => void;
}

export function FuelSupplementFastingFields(props: FuelSupplementFastingFieldsProps) {
  const activeNutrient =
    SUPPLEMENT_NUTRIENTS.find((n) => n.key === props.nutrientKey) ?? SUPPLEMENT_NUTRIENTS[0];

  if (props.kind === "supplement") {
    return (
      <View style={styles.section}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {SUPPLEMENT_NUTRIENTS.map((nut) => (
            <Chip
              key={nut.key}
              testID={`supp-nutrient-${nut.key}`}
              label={nut.label}
              domain="fuel"
              selected={props.nutrientKey === nut.key}
              onPress={() => props.onSelectNutrient(nut.key)}
            />
          ))}
        </ScrollView>
        <VitalInput
          testID="supp-name-input"
          label="Supplement Name"
          placeholder={`e.g. ${activeNutrient.defaultName}`}
          value={props.suppName}
          onChangeText={props.onChangeSuppName}
        />
        <VitalInput
          testID="supp-dose-input"
          label={`Dose (${activeNutrient.unit})`}
          placeholder="e.g. 60"
          value={props.suppDose}
          onChangeText={props.onChangeSuppDose}
          keyboardType="numeric"
        />
      </View>
    );
  }

  if (props.kind === "fasting") {
    return (
      <View style={styles.section}>
        <View style={styles.wrapRow}>
          {FASTING_OPTIONS.map((mode) => (
            <Chip
              key={mode}
              testID={`fasting-mode-${mode}`}
              label={formatFastingMode(mode)}
              domain="vita"
              selected={props.fastingMode === mode}
              onPress={() => props.onSelectFastingMode(mode)}
            />
          ))}
        </View>
        <Banner
          tone="info"
          message="Meal suggestions adapt respectfully around fasting preferences with zero judgment."
        />
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <VitalInput
        testID="alcohol-name-input"
        label="Beverage Name"
        placeholder="e.g. Lager Beer, Wine"
        value={props.drinkName}
        onChangeText={props.onChangeDrinkName}
      />
      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <VitalInput
            testID="alcohol-volume-input"
            label="Volume (mL)"
            placeholder="e.g. 330"
            value={props.drinkVolumeMl}
            onChangeText={props.onChangeDrinkVolumeMl}
            keyboardType="numeric"
          />
        </View>
        <View style={styles.gridCol}>
          <VitalInput
            testID="alcohol-abv-input"
            label="ABV (%)"
            placeholder="e.g. 5"
            value={props.drinkAbvPct}
            onChangeText={props.onChangeDrinkAbvPct}
            keyboardType="numeric"
          />
        </View>
      </View>
      <Banner tone="info" message={i18n.t("fuel.alcoholHydrationNote")} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.md },
  chipRow: { flexDirection: "row", gap: SPACING.sm, paddingVertical: 2 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  gridRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  gridCol: { flex: 1, minWidth: 130 },
});
