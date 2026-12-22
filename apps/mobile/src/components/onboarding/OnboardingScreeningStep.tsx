import React from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  CONDITION_OPTIONS,
  INJURY_OPTIONS,
  PARQ_QUESTIONS,
} from "@/src/components/onboarding/onboardingOptions";
import type { ScreeningDraft } from "@/src/components/onboarding/onboardingTypes";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Banner, Card, Chip, Toggle } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingScreeningStepProps {
  readonly value: ScreeningDraft;
  readonly onChange: (next: ScreeningDraft) => void;
  readonly conservativeActive: boolean;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

function toggleList(list: readonly string[], item: string): string[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function OnboardingScreeningStep({
  value,
  onChange,
  conservativeActive,
  error,
  saving,
  onBack,
  onNext,
  onSkip,
}: OnboardingScreeningStepProps) {
  const { palette } = useTheme();
  const hasKidney = value.conditions.includes("kidney_disease");

  return (
    <StepShell
      step={8}
      title={i18n.t("screening.title")}
      subtitle={i18n.t("screening.subtitle")}
      whyWeAsk="Screening ensures VITAL pauses deficits or intense sessions when safety flags, pregnancy, medical conditions, or care-first preferences apply."
      error={error}
      primaryLoading={saving}
      onBack={onBack}
      onPrimary={onNext}
      secondaryLabel="None of these — Skip"
      onSecondary={onSkip}
    >
      <Banner tone="info" message={i18n.t("screening.clinicalNotice")} />

      {conservativeActive ? (
        <Banner
          testID="screening-conservative-banner"
          tone="safety"
          title="Conservative Mode Active"
          message={
            hasKidney
              ? `${i18n.t("screening.conservativeNotice")} Protein scaling stays conservative (<= 0.9 g/kg) for renal safety.`
              : value.edSafeguardFlag
                ? i18n.t("screening.edSafeguardNotice")
                : i18n.t("screening.conservativeNotice")
          }
        />
      ) : null}

      <Card variant="standard" style={styles.card}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          PAR-Q+ READINESS QUESTIONS (OPTIONAL)
        </Text>
        {PARQ_QUESTIONS.map((q) => (
          <Toggle
            key={q.key}
            testID={`parq-toggle-${q.key}`}
            label={q.label}
            value={Boolean(value.parqResponses[q.key])}
            onValueChange={(checked) =>
              onChange({
                ...value,
                parqResponses: { ...value.parqResponses, [q.key]: checked },
              })
            }
          />
        ))}

        <Text style={[TYPE.caption, { color: palette.textSecondary, marginTop: SPACING.xs }]}>
          MEDICAL CONTEXT (OPTIONAL)
        </Text>
        <View style={styles.chipRow}>
          {CONDITION_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              testID={`screening-condition-${opt.id}`}
              label={opt.label}
              domain="rest"
              selected={value.conditions.includes(opt.id)}
              onPress={() =>
                onChange({ ...value, conditions: toggleList(value.conditions, opt.id) })
              }
            />
          ))}
        </View>

        <Toggle
          testID="screening-pregnancy-toggle"
          label="Currently pregnant or breastfeeding"
          subtitle="Pauses calorie deficits and highlights clinician guidance"
          value={value.pregnancyOrBreastfeeding}
          onValueChange={(pregnancyOrBreastfeeding) =>
            onChange({ ...value, pregnancyOrBreastfeeding })
          }
        />

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          RECENT OR ACTIVE INJURIES (OPTIONAL)
        </Text>
        <View style={styles.chipRow}>
          {INJURY_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              testID={`screening-injury-${opt.id}`}
              label={opt.label}
              selected={value.injuries.includes(opt.id)}
              onPress={() =>
                onChange({ ...value, injuries: toggleList(value.injuries, opt.id) })
              }
            />
          ))}
        </View>

        <Toggle
          testID="screening-ed-safeguard-toggle"
          label="Eating-disorder safeguard / gentle care"
          subtitle="Pauses calorie deficits and focuses on balanced, non-punitive rhythm"
          value={value.edSafeguardFlag}
          onValueChange={(edSafeguardFlag) => onChange({ ...value, edSafeguardFlag })}
        />

        <Toggle
          testID="screening-no-numbers-toggle"
          label={i18n.t("onboarding.noNumbersTitle")}
          subtitle={i18n.t("onboarding.noNumbersSubtitle")}
          value={value.noNumbersMode}
          onValueChange={(noNumbersMode) => onChange({ ...value, noNumbersMode })}
        />
      </Card>
    </StepShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
});
