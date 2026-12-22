import React from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  ALLERGY_OPTIONS,
  COOKING_OPTIONS,
  CUISINE_OPTIONS,
  DIETARY_PATTERN_OPTIONS,
  FASTING_DAY_OPTIONS,
} from "@/src/components/onboarding/onboardingOptions";
import type { FoodDraft } from "@/src/components/onboarding/onboardingTypes";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Card, Chip, Stepper } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { formatDietaryPattern } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingFoodStepProps {
  readonly value: FoodDraft;
  readonly onChange: (next: FoodDraft) => void;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
  readonly onSkip: () => void;
}

function toggleItem(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

export function OnboardingFoodStep({
  value,
  onChange,
  error,
  saving,
  onBack,
  onNext,
  onSkip,
}: OnboardingFoodStepProps) {
  const { palette } = useTheme();

  return (
    <StepShell
      step={7}
      title="Food culture & rhythm"
      subtitle="Set your dietary pattern, allergies, cooking style, and preferred meal cadence."
      whyWeAsk="Meal suggestions strictly exclude restricted foods (such as Jain, vegetarian, or allergens) and honor fasting schedules."
      error={error}
      primaryLoading={saving}
      onBack={onBack}
      onPrimary={onNext}
      secondaryLabel={i18n.t("onboarding.skipForNow")}
      onSecondary={onSkip}
    >
      <Card variant="standard" style={styles.card}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          {i18n.t("onboarding.dietaryPattern").toUpperCase()}
        </Text>
        <View style={styles.chipRow}>
          {DIETARY_PATTERN_OPTIONS.map((pattern) => (
            <Chip
              key={pattern}
              testID={`food-pattern-${pattern}`}
              label={formatDietaryPattern(pattern)}
              domain="fuel"
              selected={value.dietaryPattern === pattern}
              onPress={() => onChange({ ...value, dietaryPattern: pattern })}
            />
          ))}
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          ALLERGIES &amp; RESTRICTIONS (OPTIONAL)
        </Text>
        <View style={styles.chipRow}>
          {ALLERGY_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              label={opt.label}
              selected={value.restrictions.includes(opt.id)}
              onPress={() =>
                onChange({ ...value, restrictions: toggleItem(value.restrictions, opt.id) })
              }
            />
          ))}
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          CUISINE PREFERENCES
        </Text>
        <View style={styles.chipRow}>
          {CUISINE_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              label={opt.label}
              domain="fuel"
              selected={value.cuisines.includes(opt.id)}
              onPress={() => onChange({ ...value, cuisines: toggleItem(value.cuisines, opt.id) })}
            />
          ))}
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          FASTING DAYS (OPTIONAL)
        </Text>
        <View style={styles.chipRow}>
          {FASTING_DAY_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              label={opt.label}
              selected={value.fastingDays.includes(opt.id)}
              onPress={() =>
                onChange({ ...value, fastingDays: toggleItem(value.fastingDays, opt.id) })
              }
            />
          ))}
        </View>

        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>COOKING AVAILABILITY</Text>
        <View style={styles.chipRow}>
          {COOKING_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              label={opt.label}
              selected={value.cookingAvailability === opt.id}
              onPress={() => onChange({ ...value, cookingAvailability: opt.id })}
            />
          ))}
        </View>

        <Stepper
          testID="food-meals-per-day-stepper"
          label="Meals per day"
          value={value.mealsPerDay}
          min={2}
          max={6}
          step={1}
          unit="meals"
          onChange={(mealsPerDay) => onChange({ ...value, mealsPerDay })}
        />
      </Card>
    </StepShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
});
