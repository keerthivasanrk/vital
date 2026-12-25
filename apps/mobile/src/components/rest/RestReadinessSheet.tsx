import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Chip } from "@/src/components/ui/Chip";
import { Stepper } from "@/src/components/ui/Stepper";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import type { ReadinessCheckinInput } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

const SCALE_1_TO_5 = [1, 2, 3, 4, 5] as const;

export interface RestReadinessSheetProps {
  readonly visible: boolean;
  readonly busy: boolean;
  readonly initialSleepHours?: number;
  readonly onClose: () => void;
  readonly onSubmit: (payload: ReadinessCheckinInput) => void;
}

export function RestReadinessSheet({
  visible,
  busy,
  initialSleepHours = 7.5,
  onClose,
  onSubmit,
}: RestReadinessSheetProps) {
  const { palette } = useTheme();
  const [sleepHours, setSleepHours] = useState(initialSleepHours);
  const [soreness, setSoreness] = useState(2);
  const [stress, setStress] = useState(2);
  const [includeHr, setIncludeHr] = useState(false);
  const [hrDelta, setHrDelta] = useState(0);

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={i18n.t("rest.readinessTitle")}
      subtitle="Transparent weights: Sleep 45%, Soreness 25%, Stress 30% (or 20% + 10% HR)"
    >
      <Stepper
        testID="readiness-sleep-stepper"
        label={i18n.t("rest.sleepHours")}
        value={sleepHours}
        min={0}
        max={24}
        step={0.5}
        formatValue={(v) => `${v.toFixed(1)} h`}
        onChange={setSleepHours}
      />

      <View style={styles.section}>
        <Text style={[TYPE.callout, { color: palette.textPrimary }]}>{i18n.t("rest.soreness")}</Text>
        <View style={styles.chipRow}>
          {SCALE_1_TO_5.map((n) => (
            <Chip
              key={n}
              testID={`readiness-soreness-${n}`}
              domain="rest"
              selected={soreness === n}
              label={String(n)}
              accessibilityLabel={`Soreness ${n} out of 5`}
              onPress={() => setSoreness(n)}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[TYPE.callout, { color: palette.textPrimary }]}>{i18n.t("rest.stress")}</Text>
        <View style={styles.chipRow}>
          {SCALE_1_TO_5.map((n) => (
            <Chip
              key={n}
              testID={`readiness-stress-${n}`}
              domain="rest"
              selected={stress === n}
              label={String(n)}
              accessibilityLabel={`Stress ${n} out of 5`}
              onPress={() => setStress(n)}
            />
          ))}
        </View>
      </View>

      <Toggle
        testID="readiness-hr-toggle"
        label="Include Resting HR delta (+10% weight)"
        subtitle="Beats per minute above or below your usual resting baseline"
        value={includeHr}
        onValueChange={setIncludeHr}
      />

      {includeHr ? (
        <Stepper
          testID="readiness-hr-stepper"
          label={i18n.t("rest.restingHrDelta")}
          value={hrDelta}
          min={-20}
          max={40}
          step={1}
          formatValue={(v) => `${v > 0 ? "+" : ""}${v} bpm`}
          onChange={setHrDelta}
        />
      ) : null}

      <VitalButton
        testID="submit-readiness-btn"
        label="Save Readiness Check-In"
        loading={busy}
        onPress={() =>
          onSubmit({
            sleep_hours: sleepHours,
            soreness_1_to_5: soreness,
            stress_1_to_5: stress,
            ...(includeHr ? { resting_hr_delta: hrDelta } : {}),
          })
        }
      />
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.xs + 2 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
});
