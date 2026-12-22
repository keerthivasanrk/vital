import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { NOTIFICATION_TONE_OPTIONS } from "@/src/components/onboarding/onboardingOptions";
import type { RemindersDraft } from "@/src/components/onboarding/onboardingTypes";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Card, Chip, Stepper, Toggle, VitalInput } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingRemindersStepProps {
  readonly value: RemindersDraft;
  readonly onChange: (next: RemindersDraft) => void;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

export function OnboardingRemindersStep({
  value,
  onChange,
  error,
  saving,
  onBack,
  onNext,
  onSkip,
}: OnboardingRemindersStepProps) {
  const { palette } = useTheme();

  return (
    <StepShell
      step={9}
      title="Calm reminders & quiet hours"
      subtitle="Pick a tone, daily reminder cap, and quiet hours so notifications never overwhelm."
      whyWeAsk="Capping daily nudges and honoring quiet hours protects focus and prevents alert fatigue."
      error={error}
      primaryLoading={saving}
      onBack={onBack}
      onPrimary={onNext}
      secondaryLabel={i18n.t("onboarding.skipForNow")}
      onSecondary={onSkip}
    >
      <Card variant="standard" style={styles.card}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>NOTIFICATION TONE</Text>
        <View style={styles.chipRow}>
          {NOTIFICATION_TONE_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              testID={`reminders-tone-${opt.id}`}
              label={opt.label}
              domain="vita"
              selected={value.notificationTone === opt.id}
              onPress={() => onChange({ ...value, notificationTone: opt.id })}
            />
          ))}
        </View>

        <Stepper
          testID="reminders-cap-stepper"
          label="Maximum reminders per day"
          value={value.dailyReminderCap}
          min={0}
          max={12}
          step={1}
          unit="per day"
          rangeCaption="Recommended: 2–5 calm reminders"
          onChange={(dailyReminderCap) => onChange({ ...value, dailyReminderCap })}
        />

        <View style={styles.gridRow}>
          <View style={styles.col}>
            <VitalInput
              testID="reminders-quiet-start"
              label="Quiet Hours Start"
              placeholder="22:30"
              value={value.quietHoursStart}
              onChangeText={(quietHoursStart) => onChange({ ...value, quietHoursStart })}
            />
          </View>
          <View style={styles.col}>
            <VitalInput
              testID="reminders-quiet-end"
              label="Quiet Hours End"
              placeholder="07:00"
              value={value.quietHoursEnd}
              onChangeText={(quietHoursEnd) => onChange({ ...value, quietHoursEnd })}
            />
          </View>
        </View>

        <Toggle
          label="Workout reminders"
          value={value.workoutReminders}
          onValueChange={(workoutReminders) => onChange({ ...value, workoutReminders })}
        />
        <Toggle
          label="Meal & fuel nudges"
          value={value.mealReminders}
          onValueChange={(mealReminders) => onChange({ ...value, mealReminders })}
        />
        <Toggle
          label="Hydration nudges"
          value={value.hydrationReminders}
          onValueChange={(hydrationReminders) => onChange({ ...value, hydrationReminders })}
        />
        <Toggle
          label="Pulse social updates"
          subtitle="Keep muted if you prefer zero social notifications"
          value={value.socialNotifications}
          onValueChange={(socialNotifications) => onChange({ ...value, socialNotifications })}
        />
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
