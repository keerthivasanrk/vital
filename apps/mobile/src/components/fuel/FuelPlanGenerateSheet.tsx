import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Chip } from "@/src/components/ui/Chip";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import type { MealPlanGenerateInput } from "@/src/lib/api";
import { formatDietaryPattern } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { SPACING } from "@/src/theme/tokens";

type DietaryChoice = "auto" | "vegetarian" | "eggitarian" | "non_vegetarian" | "vegan" | "jain";

const DIETARY_CHOICES: readonly DietaryChoice[] = [
  "auto",
  "vegetarian",
  "eggitarian",
  "non_vegetarian",
  "vegan",
  "jain",
];

interface FuelPlanGenerateSheetProps {
  readonly visible: boolean;
  readonly loading: boolean;
  readonly initialDietary?: string | null;
  readonly initialBudget?: number | null;
  readonly initialMaxPrep?: number;
  readonly onGenerate: (input: MealPlanGenerateInput) => void;
  readonly onClose: () => void;
}

function resolveInitialDietary(raw?: string | null): DietaryChoice {
  if (
    raw === "vegetarian" ||
    raw === "eggitarian" ||
    raw === "non_vegetarian" ||
    raw === "vegan" ||
    raw === "jain"
  ) {
    return raw;
  }
  return "auto";
}

interface GenerateFormProps {
  readonly loading: boolean;
  readonly initialDietary?: string | null;
  readonly initialBudget?: number | null;
  readonly initialMaxPrep?: number;
  readonly onGenerate: (input: MealPlanGenerateInput) => void;
}

function FuelPlanGenerateForm({
  loading,
  initialDietary,
  initialBudget,
  initialMaxPrep,
  onGenerate,
}: GenerateFormProps) {
  const [dietary, setDietary] = useState<DietaryChoice>(() =>
    resolveInitialDietary(initialDietary)
  );
  const [budgetText, setBudgetText] = useState(() =>
    initialBudget ? String(initialBudget) : ""
  );
  const [prepText, setPrepText] = useState(() => String(initialMaxPrep ?? 30));

  const handleSubmit = () => {
    const budget = parseInt(budgetText, 10);
    const maxPrep = parseInt(prepText, 10);
    onGenerate({
      force_regenerate: true,
      dietary_pattern: dietary === "auto" ? null : dietary,
      budget_inr_per_day: Number.isFinite(budget) && budget >= 50 ? budget : null,
      max_prep_minutes: Number.isFinite(maxPrep) && maxPrep >= 5 ? maxPrep : 30,
    });
  };

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {DIETARY_CHOICES.map((choice) => (
          <Chip
            key={choice}
            testID={`plan-gen-diet-${choice}`}
            label={choice === "auto" ? "Profile Default" : formatDietaryPattern(choice)}
            domain="fuel"
            selected={dietary === choice}
            onPress={() => setDietary(choice)}
          />
        ))}
      </ScrollView>

      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <VitalInput
            testID="plan-gen-budget-input"
            label={i18n.t("fuel.budgetInrFilter")}
            placeholder="e.g. 250"
            value={budgetText}
            onChangeText={setBudgetText}
            keyboardType="numeric"
          />
        </View>
        <View style={styles.gridCol}>
          <VitalInput
            testID="plan-gen-prep-input"
            label={i18n.t("fuel.prepMinutesFilter")}
            placeholder="e.g. 30"
            value={prepText}
            onChangeText={setPrepText}
            keyboardType="numeric"
          />
        </View>
      </View>

      <VitalButton
        testID="confirm-generate-plan-btn"
        label="Generate 7-Day Plan"
        loading={loading}
        onPress={handleSubmit}
      />
    </>
  );
}

export function FuelPlanGenerateSheet({
  visible,
  loading,
  initialDietary,
  initialBudget,
  initialMaxPrep,
  onGenerate,
  onClose,
}: FuelPlanGenerateSheetProps) {
  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={i18n.t("fuel.generatePlan")}
      subtitle={i18n.t("fuel.bestFitPlan")}
    >
      {visible ? (
        <FuelPlanGenerateForm
          loading={loading}
          initialDietary={initialDietary}
          initialBudget={initialBudget}
          initialMaxPrep={initialMaxPrep}
          onGenerate={onGenerate}
        />
      ) : null}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", gap: SPACING.sm, paddingVertical: 2 },
  gridRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  gridCol: { flex: 1, minWidth: 130 },
});
