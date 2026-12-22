import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Banner, BottomSheet, PrimaryButton, VitalInput } from "@/src/components/ui";
import type { AuraPlanTarget, CustomizeTargetsResponse } from "@/src/lib/api";
import { SPACING } from "@/src/theme/tokens";

export interface AdjustTargetsSheetProps {
  readonly visible: boolean;
  readonly target: AuraPlanTarget | null;
  readonly onClose: () => void;
  readonly onSave: (payload: Record<string, number>) => Promise<CustomizeTargetsResponse>;
}

interface AdjustTargetsFormProps {
  readonly target: AuraPlanTarget;
  readonly onClose: () => void;
  readonly onSave: (payload: Record<string, number>) => Promise<CustomizeTargetsResponse>;
  readonly onErrorChange: (msg: string | undefined) => void;
}

function AdjustTargetsForm({
  target,
  onClose,
  onSave,
  onErrorChange,
}: AdjustTargetsFormProps) {
  const [calories, setCalories] = useState(
    target.calorie_target_kcal ? String(Math.round(target.calorie_target_kcal)) : ""
  );
  const [protein, setProtein] = useState(
    target.protein_g ? String(Math.round(target.protein_g)) : ""
  );
  const [hydration, setHydration] = useState(String(Math.round(target.hydration_ml)));
  const [steps, setSteps] = useState(String(Math.round(target.daily_steps_target)));
  const [saving, setSaving] = useState(false);
  const [adjustments, setAdjustments] = useState<readonly string[]>([]);

  async function handleSave(): Promise<void> {
    if (saving) return;
    onErrorChange(undefined);
    setAdjustments([]);

    const payload: Record<string, number> = {};
    const cNum = parseInt(calories, 10);
    const pNum = parseInt(protein, 10);
    const hNum = parseInt(hydration, 10);
    const sNum = parseInt(steps, 10);

    if (calories.trim() && Number.isFinite(cNum)) payload.calorie_target_kcal = cNum;
    if (protein.trim() && Number.isFinite(pNum)) payload.protein_g = pNum;
    if (hydration.trim() && Number.isFinite(hNum)) payload.hydration_ml = hNum;
    if (steps.trim() && Number.isFinite(sNum)) payload.daily_steps_target = sNum;

    setSaving(true);
    try {
      const res = await onSave(payload);
      if (res.safety_adjustments.length > 0) {
        setAdjustments(res.safety_adjustments);
      } else {
        onClose();
      }
    } catch (err) {
      onErrorChange(err instanceof Error ? err.message : "Could not adjust targets.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.form}>
      {adjustments.length > 0 ? (
        <Banner
          testID="adjust-targets-guardrail-banner"
          tone="warning"
          title="Safety Guardrail Applied"
          message={adjustments.join(" ")}
        />
      ) : null}

      <VitalInput
        testID="adjust-calories-input"
        label="Daily Calories (kcal, 1000–6000)"
        keyboardType="numeric"
        value={calories}
        onChangeText={setCalories}
      />
      <VitalInput
        testID="adjust-protein-input"
        label="Protein (g/day, 30–400)"
        keyboardType="numeric"
        value={protein}
        onChangeText={setProtein}
      />
      <VitalInput
        testID="adjust-hydration-input"
        label="Hydration (ml/day, 800–6000)"
        keyboardType="numeric"
        value={hydration}
        onChangeText={setHydration}
      />
      <VitalInput
        testID="adjust-steps-input"
        label="Daily Steps Target (1000–50000)"
        keyboardType="numeric"
        value={steps}
        onChangeText={setSteps}
      />

      <PrimaryButton
        testID="adjust-targets-save-btn"
        label="Save Guardrailed Targets"
        loading={saving}
        onPress={() => void handleSave()}
      />
    </View>
  );
}

export function AdjustTargetsSheet({
  visible,
  target,
  onClose,
  onSave,
}: AdjustTargetsSheetProps) {
  const [error, setError] = useState<string | undefined>(undefined);

  return (
    <BottomSheet
      testID="adjust-targets-sheet"
      visible={visible}
      onClose={() => {
        setError(undefined);
        onClose();
      }}
      title="Adjust Targets"
      subtitle="Adult safety floors and Conservative Mode caps remain protected automatically."
      error={error}
      maxHeight={540}
    >
      {visible && target ? (
        <AdjustTargetsForm
          key={`${target.id ?? "t"}-${target.calorie_target_kcal ?? "q"}`}
          target={target}
          onClose={onClose}
          onSave={onSave}
          onErrorChange={setError}
        />
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: SPACING.md },
});
