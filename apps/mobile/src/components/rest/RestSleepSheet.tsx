import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Chip } from "@/src/components/ui/Chip";
import { Stepper } from "@/src/components/ui/Stepper";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import type { SleepLogCreateInput } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

const QUALITY_SCALE = [1, 2, 3, 4, 5] as const;

export interface RestSleepSheetProps {
  readonly visible: boolean;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onSubmit: (payload: SleepLogCreateInput) => void;
}

export function RestSleepSheet({
  visible,
  busy,
  onClose,
  onSubmit,
}: RestSleepSheetProps) {
  const { palette } = useTheme();
  const [durationHours, setDurationHours] = useState(7.5);
  const [quality, setQuality] = useState(4);

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={i18n.t("rest.bedsideLogTitle")}
      subtitle={`${i18n.t("rest.aasmTarget")} · No bedroom camera required`}
    >
      <Stepper
        testID="sleep-duration-stepper"
        label={i18n.t("rest.sleepHours")}
        value={durationHours}
        min={1}
        max={16}
        step={0.5}
        formatValue={(v) => `${v.toFixed(1)} h`}
        onChange={setDurationHours}
      />

      <View style={styles.section}>
        <Text style={[TYPE.callout, { color: palette.textPrimary }]}>
          {i18n.t("rest.sleepQuality")}
        </Text>
        <View style={styles.chipRow}>
          {QUALITY_SCALE.map((q) => (
            <Chip
              key={q}
              testID={`sleep-quality-${q}`}
              domain="rest"
              selected={quality === q}
              label={String(q)}
              accessibilityLabel={`Sleep quality ${q} out of 5`}
              onPress={() => setQuality(q)}
            />
          ))}
        </View>
      </View>

      <VitalButton
        testID="submit-sleep-btn"
        label="Save Sleep Entry"
        loading={busy}
        onPress={() =>
          onSubmit({
            duration_hours: durationHours,
            quality_1_to_5: quality,
            source: "manual",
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
