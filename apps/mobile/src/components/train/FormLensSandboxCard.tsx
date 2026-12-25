import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Activity } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Chip } from "@/src/components/ui/Chip";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import {
  createFormLensState,
  type FormLensExercise,
  stepFormLensState,
} from "@/src/lib/sensors/formLensMath";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const FORM_EXERCISES: readonly { readonly key: FormLensExercise; readonly label: string }[] = [
  { key: "squat", label: "Squat" },
  { key: "pushup", label: "Push-Up" },
  { key: "plank", label: "Plank" },
];

export function FormLensSandboxCard({ formLensEnabled }: { readonly formLensEnabled: boolean }) {
  const { palette } = useTheme();
  const [lensExercise, setLensExercise] = useState<FormLensExercise>("squat");
  const [lensState, setLensState] = useState(() => createFormLensState("squat"));

  function runSimulatedFormStep(): void {
    if (lensExercise === "squat") {
      const down = stepFormLensState(lensState, {
        hip: { x: 1, y: 1 },
        knee: { x: 0, y: 1 },
        ankle: { x: 0, y: 0 },
      });
      setLensState(
        stepFormLensState(down, {
          hip: { x: 0, y: 2 },
          knee: { x: 0, y: 1 },
          ankle: { x: 0, y: 0 },
        })
      );
      return;
    }
    if (lensExercise === "pushup") {
      const down = stepFormLensState(lensState, {
        shoulder: { x: 1, y: 1 },
        elbow: { x: 0, y: 1 },
        wrist: { x: 0, y: 0 },
      });
      setLensState(
        stepFormLensState(down, {
          shoulder: { x: 0, y: 2 },
          elbow: { x: 0, y: 1 },
          wrist: { x: 0, y: 0 },
        })
      );
      return;
    }
    setLensState(
      stepFormLensState(
        lensState,
        { shoulder: { x: 0, y: 1 }, hip: { x: 1, y: 1 }, ankle: { x: 2, y: 1 } },
        2
      )
    );
  }

  return (
    <VitalSurface style={{ gap: SPACING.sm }}>
      <View style={styles.rowBetween}>
        <View style={styles.row}>
          <Activity size={18} color={palette.accentAIText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {i18n.t("train.formLensBeta")}
          </Text>
        </View>
        <Badge tone="ai" label="On-Device Prototype — Zero Camera Upload" />
      </View>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        {formLensEnabled
          ? "Experimental MoveNet angle counter active on-device."
          : "Feature flag form_lens_spike is off for live camera feed; offline angle math sandbox available below."}
      </Text>
      <View style={styles.rowWrap}>
        {FORM_EXERCISES.map((item) => (
          <Chip
            key={item.key}
            testID={`form-lens-ex-${item.key}`}
            domain="vita"
            selected={lensExercise === item.key}
            label={item.label}
            onPress={() => {
              setLensExercise(item.key);
              setLensState(createFormLensState(item.key));
            }}
          />
        ))}
      </View>
      <Text
        testID="form-lens-counter"
        style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}
      >
        {lensExercise === "plank"
          ? `Hold: ${formatNumber(lensState.holdSeconds, { decimals: 1 })} s`
          : `Reps: ${formatNumber(lensState.repCount)}`}
        {" · "}Angle: {formatNumber(lensState.lastAngleDeg, { decimals: 1 })}°
      </Text>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{lensState.cue}</Text>
      <VitalButton
        testID="form-lens-simulate-btn"
        label={lensExercise === "plank" ? "Simulate 2s Hold" : "Simulate Rep Cycle"}
        variant="secondary"
        compact
        onPress={runSimulatedFormStep}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
});
