import React from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  EXPERIENCE_OPTIONS,
  PRIMARY_GOAL_OPTIONS,
  SECONDARY_GOAL_OPTIONS,
} from "@/src/components/onboarding/onboardingOptions";
import type { GoalDraft } from "@/src/components/onboarding/onboardingTypes";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Card, Chip } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingGoalStepProps {
  readonly value: GoalDraft;
  readonly onChange: (next: GoalDraft) => void;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

export function OnboardingGoalStep({
  value,
  onChange,
  error,
  saving,
  onNext,
  onSkip,
}: OnboardingGoalStepProps) {
  const { palette } = useTheme();

  function toggleSecondary(id: string): void {
    const exists = value.secondaryObjectives.includes(id);
    const nextSecondary = exists
      ? value.secondaryObjectives.filter((item) => item !== id)
      : [...value.secondaryObjectives, id];
    onChange({ ...value, secondaryObjectives: nextSecondary });
  }

  return (
    <StepShell
      step={3}
      title="What matters most right now?"
      subtitle="Choose one primary focus and any supporting habits you want to grow."
      whyWeAsk="Your primary focus shapes daily energy targets, training splits, and calm habit nudges."
      error={error}
      primaryLoading={saving}
      onPrimary={onNext}
      secondaryLabel={i18n.t("onboarding.skipForNow")}
      onSecondary={onSkip}
    >
      <Card variant="standard" style={styles.card}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>PRIMARY GOAL</Text>
        <View style={styles.chipRow}>
          {PRIMARY_GOAL_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              testID={`goal-primary-${opt.id}`}
              label={opt.label}
              domain="vita"
              selected={value.primaryObjective === opt.id}
              onPress={() => onChange({ ...value, primaryObjective: opt.id })}
            />
          ))}
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary, marginTop: SPACING.xs }]}>
          SECONDARY INTERESTS (OPTIONAL)
        </Text>
        <View style={styles.chipRow}>
          {SECONDARY_GOAL_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              testID={`goal-secondary-${opt.id}`}
              label={opt.label}
              domain="fuel"
              selected={value.secondaryObjectives.includes(opt.id)}
              onPress={() => toggleSecondary(opt.id)}
            />
          ))}
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary, marginTop: SPACING.xs }]}>
          EXPERIENCE BASELINE
        </Text>
        <View style={styles.chipRow}>
          {EXPERIENCE_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              testID={`goal-exp-${opt.id}`}
              label={opt.label}
              domain="train"
              selected={value.experienceLevel === opt.id}
              onPress={() => onChange({ ...value, experienceLevel: opt.id })}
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
});
