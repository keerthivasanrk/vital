import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { convertBodyUnits } from "@/src/components/onboarding/onboardingDraft";
import { BIOLOGICAL_SEX_OPTIONS } from "@/src/components/onboarding/onboardingOptions";
import type { BodyDraft, UnitSystem } from "@/src/components/onboarding/onboardingTypes";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Banner, Card, Chip, SegmentedControl, Toggle, VitalInput } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingBodyStepProps {
  readonly value: BodyDraft;
  readonly onChange: (next: BodyDraft) => void;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

const UNIT_OPTIONS: readonly { readonly value: UnitSystem; readonly label: string }[] = [
  { value: "metric", label: "Metric (cm / kg)" },
  { value: "imperial", label: "Imperial (ft·in / lbs)" },
];

export function OnboardingBodyStep({
  value,
  onChange,
  error,
  saving,
  onBack,
  onNext,
  onSkip,
}: OnboardingBodyStepProps) {
  const { palette } = useTheme();

  return (
    <StepShell
      step={5}
      title="Body basics (or skip numbers)"
      subtitle="Share measurements for deterministic targets, or choose a qualitative baseline."
      whyWeAsk="Height, weight, and optional waist help compute Mifflin-St Jeor energy ranges and EFSA hydration. Skipping keeps everything qualitative and private."
      error={error}
      primaryLoading={saving}
      onBack={onBack}
      onPrimary={onNext}
      secondaryLabel={i18n.t("onboarding.skipForNow")}
      onSecondary={onSkip}
    >
      <Card variant="standard" style={styles.card}>
        <SegmentedControl
          testID="body-unit-switch"
          accessibilityLabel="Measurement units"
          options={UNIT_OPTIONS}
          value={value.unitSystem}
          onChange={(nextUnit) => onChange(convertBodyUnits(value, nextUnit))}
        />

        <Toggle
          testID="body-prefer-not-to-say-toggle"
          label="Prefer not to say (use qualitative baseline)"
          subtitle="Skip weight and height numbers and receive habit-based guidance instead"
          value={value.preferNotToSay}
          onValueChange={(next) => onChange({ ...value, preferNotToSay: next })}
        />

        {value.preferNotToSay ? (
          <Banner
            tone="info"
            message="Qualitative baseline selected. No BMI, BMR, or calorie numbers will be required."
          />
        ) : (
          <>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              BIOLOGICAL SEX (FOR BMR EQUATION ONLY)
            </Text>
            <View style={styles.chipRow}>
              {BIOLOGICAL_SEX_OPTIONS.map((opt) => (
                <Chip
                  key={opt.id}
                  testID={`body-sex-${opt.id}`}
                  label={opt.label}
                  selected={value.biologicalSex === opt.id}
                  onPress={() => onChange({ ...value, biologicalSex: opt.id })}
                />
              ))}
            </View>

            {value.unitSystem === "metric" ? (
              <View style={styles.gridRow}>
                <View style={styles.col}>
                  <VitalInput
                    testID="body-height-cm"
                    label="Height (cm)"
                    keyboardType="numeric"
                    value={value.heightCm}
                    onChangeText={(heightCm) => onChange({ ...value, heightCm })}
                  />
                </View>
                <View style={styles.col}>
                  <VitalInput
                    testID="body-weight-kg"
                    label="Weight (kg)"
                    keyboardType="numeric"
                    value={value.weightKg}
                    onChangeText={(weightKg) => onChange({ ...value, weightKg })}
                  />
                </View>
              </View>
            ) : (
              <>
                <View style={styles.gridRow}>
                  <View style={styles.col}>
                    <VitalInput
                      testID="body-height-ft"
                      label="Height (ft)"
                      keyboardType="numeric"
                      value={value.heightFt}
                      onChangeText={(heightFt) => onChange({ ...value, heightFt })}
                    />
                  </View>
                  <View style={styles.col}>
                    <VitalInput
                      testID="body-height-in"
                      label="Height (in)"
                      keyboardType="numeric"
                      value={value.heightIn}
                      onChangeText={(heightIn) => onChange({ ...value, heightIn })}
                    />
                  </View>
                </View>
                <VitalInput
                  testID="body-weight-lbs"
                  label="Weight (lbs)"
                  keyboardType="numeric"
                  value={value.weightLbs}
                  onChangeText={(weightLbs) => onChange({ ...value, weightLbs })}
                />
              </>
            )}

            <View style={styles.gridRow}>
              <View style={styles.col}>
                <VitalInput
                  testID="body-waist-input"
                  label={value.unitSystem === "metric" ? "Waist (cm, optional)" : "Waist (in, optional)"}
                  placeholder="Optional"
                  keyboardType="numeric"
                  value={value.unitSystem === "metric" ? value.waistCm : value.waistIn}
                  onChangeText={(raw) =>
                    onChange(
                      value.unitSystem === "metric" ? { ...value, waistCm: raw } : { ...value, waistIn: raw }
                    )
                  }
                />
              </View>
              <View style={styles.col}>
                <VitalInput
                  testID="body-fat-input"
                  label="Body fat % (optional)"
                  placeholder="Optional"
                  keyboardType="numeric"
                  value={value.bodyFatPct}
                  onChangeText={(bodyFatPct) => onChange({ ...value, bodyFatPct })}
                />
              </View>
            </View>
          </>
        )}

        <Toggle
          testID="body-hide-weight-trends-toggle"
          label={i18n.t("onboarding.hideWeightTrendsTitle")}
          subtitle={i18n.t("onboarding.hideWeightTrendsSubtitle")}
          value={value.hideWeightTrends}
          onValueChange={(hideWeightTrends) => onChange({ ...value, hideWeightTrends })}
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
