import React from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  ACTIVITY_LEVEL_OPTIONS,
  EQUIPMENT_OPTIONS,
  WORK_SCHEDULE_OPTIONS,
} from "@/src/components/onboarding/onboardingOptions";
import type { LifestyleDraft } from "@/src/components/onboarding/onboardingTypes";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Card, Chip, Stepper, VitalInput } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingLifestyleStepProps {
  readonly value: LifestyleDraft;
  readonly onChange: (next: LifestyleDraft) => void;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

export function OnboardingLifestyleStep({
  value,
  onChange,
  error,
  saving,
  onBack,
  onNext,
  onSkip,
}: OnboardingLifestyleStepProps) {
  const { palette } = useTheme();

  function toggleEquipment(id: string): void {
    const exists = value.homeEquipment.includes(id);
    const next = exists
      ? value.homeEquipment.filter((item) => item !== id)
      : [...value.homeEquipment, id];
    onChange({ ...value, homeEquipment: next });
  }

  return (
    <StepShell
      step={6}
      title="Your daily routine & schedule"
      subtitle="Help VITAL fit sessions and reminders around your real workday and sleep."
      whyWeAsk="Daily activity level scales TDEE cleanly, and your wake/sleep window keeps missions realistic."
      error={error}
      primaryLoading={saving}
      onBack={onBack}
      onPrimary={onNext}
      secondaryLabel={i18n.t("onboarding.skipForNow")}
      onSecondary={onSkip}
    >
      <Card variant="standard" style={styles.card}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>WORK SCHEDULE</Text>
        <View style={styles.chipRow}>
          {WORK_SCHEDULE_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              label={opt.label}
              selected={value.workSchedule === opt.id}
              onPress={() => onChange({ ...value, workSchedule: opt.id })}
            />
          ))}
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>ACTIVITY LEVEL</Text>
        <View style={styles.chipRow}>
          {ACTIVITY_LEVEL_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              testID={`lifestyle-activity-${opt.id}`}
              label={opt.label}
              domain="flow"
              selected={value.activityLevel === opt.id}
              onPress={() => onChange({ ...value, activityLevel: opt.id })}
            />
          ))}
        </View>

        <View style={styles.gridRow}>
          <View style={styles.col}>
            <VitalInput
              label="Wake Time"
              placeholder="07:00"
              value={value.wakeTime}
              onChangeText={(wakeTime) => onChange({ ...value, wakeTime })}
            />
          </View>
          <View style={styles.col}>
            <VitalInput
              label="Sleep Time"
              placeholder="22:30"
              value={value.sleepTime}
              onChangeText={(sleepTime) => onChange({ ...value, sleepTime })}
            />
          </View>
        </View>

        <Stepper
          testID="lifestyle-weekly-days-stepper"
          label="Workout sessions per week"
          value={value.weeklyDays}
          min={1}
          max={7}
          step={1}
          unit="days"
          onChange={(weeklyDays) => onChange({ ...value, weeklyDays })}
        />

        <Stepper
          testID="lifestyle-minutes-stepper"
          label="Minutes per session"
          value={value.workoutMinutes}
          min={15}
          max={120}
          step={15}
          unit="min"
          onChange={(workoutMinutes) => onChange({ ...value, workoutMinutes })}
        />

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          HOME EQUIPMENT (OPTIONAL)
        </Text>
        <View style={styles.chipRow}>
          {EQUIPMENT_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              label={opt.label}
              domain="train"
              selected={value.homeEquipment.includes(opt.id)}
              onPress={() => toggleEquipment(opt.id)}
            />
          ))}
        </View>
      </Card>
    </StepShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  gridRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  col: { flexGrow: 1, minWidth: 120 },
});
