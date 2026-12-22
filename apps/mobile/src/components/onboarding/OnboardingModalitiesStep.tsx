import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { MODALITY_OPTIONS } from "@/src/components/onboarding/onboardingOptions";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Card, Chip } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { formatModality, type TrainingModality } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingModalitiesStepProps {
  readonly value: readonly TrainingModality[];
  readonly onChange: (next: readonly TrainingModality[]) => void;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

export function OnboardingModalitiesStep({
  value,
  onChange,
  error,
  saving,
  onBack,
  onNext,
  onSkip,
}: OnboardingModalitiesStepProps) {
  const { palette } = useTheme();

  function toggleModality(mod: TrainingModality): void {
    const exists = value.includes(mod);
    const next = exists ? value.filter((item) => item !== mod) : [...value, mod];
    onChange(next);
  }

  return (
    <StepShell
      step={4}
      title="How do you like to move?"
      subtitle="Select all training environments and styles you enjoy or want to try."
      whyWeAsk="Your Blueprint adapts workouts to where you actually train—home, gym, park, or track."
      error={error}
      primaryLoading={saving}
      onBack={onBack}
      onPrimary={onNext}
      secondaryLabel={i18n.t("onboarding.skipForNow")}
      onSecondary={onSkip}
    >
      <Card variant="standard" style={styles.card}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          {i18n.t("onboarding.modalities").toUpperCase()}
        </Text>
        <View style={styles.chipRow}>
          {MODALITY_OPTIONS.map((mod) => (
            <Chip
              key={mod}
              testID={`modality-${mod}`}
              label={formatModality(mod)}
              domain="train"
              selected={value.includes(mod)}
              onPress={() => toggleModality(mod)}
            />
          ))}
        </View>
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>
          You can mix multiple styles or change them anytime from Train.
        </Text>
      </Card>
    </StepShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
});
