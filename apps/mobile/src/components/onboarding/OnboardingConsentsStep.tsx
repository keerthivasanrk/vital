import React from "react";
import { StyleSheet, Text } from "react-native";
import { OPTIONAL_CONSENT_SPECS } from "@/src/components/onboarding/onboardingOptions";
import type { ConsentsDraft } from "@/src/components/onboarding/onboardingTypes";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Banner, Card, Toggle } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { formatConsentLabel } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingConsentsStepProps {
  readonly value: ConsentsDraft;
  readonly onChange: (next: ConsentsDraft) => void;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
  readonly onSkipOptional: () => void;
}

export function OnboardingConsentsStep({
  value,
  onChange,
  error,
  saving,
  onBack,
  onNext,
  onSkipOptional,
}: OnboardingConsentsStepProps) {
  const { palette } = useTheme();

  return (
    <StepShell
      step={10}
      title="Optional sharing & privacy choices"
      subtitle="All 5 optional consents start off. Enable only what serves you—every choice is revocable anytime in Account Centre."
      whyWeAsk="Under the DPDP Act, optional features like photo analysis, AI context, and sensor sync require explicit opt-in."
      error={error}
      primaryLoading={saving}
      onBack={onBack}
      onPrimary={onNext}
      secondaryLabel="Continue without optional sharing"
      onSecondary={onSkipOptional}
    >
      <Banner
        tone="info"
        message="Core health tracking, deterministic targets, and Aura Plan work fully even if every optional toggle below stays off."
      />

      <Card variant="standard" style={styles.card}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          OPTIONAL DPDP CONSENTS (UNTICKED BY DEFAULT)
        </Text>
        {OPTIONAL_CONSENT_SPECS.map((item) => (
          <Toggle
            key={item.type}
            testID={`consent-toggle-${item.type}`}
            label={formatConsentLabel(item.type)}
            subtitle={item.purpose}
            value={value[item.type]}
            onValueChange={(granted) =>
              onChange({ ...value, [item.type]: granted })
            }
          />
        ))}
      </Card>
    </StepShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
});
