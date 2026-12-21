import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface OnboardingStepThreeProps {
  readonly gymAvailable: boolean;
  readonly onSelectGymAvailable: (val: boolean) => void;
  readonly activityLevel: string;
  readonly onSelectActivityLevel: (val: string) => void;
  readonly dietPref: readonly string[];
  readonly onToggleDietPref: (val: string) => void;
  readonly error: string | null;
  readonly loading: boolean;
  readonly onBack: () => void;
  readonly onFinish: () => void;
}

export function OnboardingStepThree({
  gymAvailable,
  onSelectGymAvailable,
  activityLevel,
  onSelectActivityLevel,
  dietPref,
  onToggleDietPref,
  error,
  loading,
  onBack,
  onFinish,
}: OnboardingStepThreeProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={styles.formGap}>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>TRAINING ENVIRONMENT</Text>
      <View style={styles.chipRow}>
        {[
          { id: true, label: "Gym Access" },
          { id: false, label: "Home / Outdoors" },
        ].map((opt) => {
          const active = gymAvailable === opt.id;
          return (
            <Pressable
              key={opt.label}
              onPress={() => onSelectGymAvailable(opt.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.accentLimeSoft : palette.surfaceElevated,
                  borderColor: active ? palette.accentLimeText : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.secondary,
                  { color: active ? palette.accentLimeText : palette.textPrimary },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>ACTIVITY BASELINE</Text>
      <View style={styles.chipRow}>
        {[
          { id: "sedentary", label: "Desk-bound" },
          { id: "lightly_active", label: "Lightly Active" },
          { id: "moderately_active", label: "3–5x / wk" },
          { id: "very_active", label: "High Volume" },
        ].map((act) => {
          const active = activityLevel === act.id;
          return (
            <Pressable
              key={act.id}
              onPress={() => onSelectActivityLevel(act.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.accentLimeSoft : palette.surfaceElevated,
                  borderColor: active ? palette.accentLimeText : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.secondary,
                  { color: active ? palette.accentLimeText : palette.textPrimary },
                ]}
              >
                {act.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>FOOD PREFERENCE</Text>
      <View style={styles.chipRow}>
        {[
          { id: "indian_home", label: "Indian Home" },
          { id: "vegetarian", label: "Vegetarian" },
          { id: "high_protein", label: "High Protein" },
        ].map((fp) => {
          const active = dietPref.includes(fp.id);
          return (
            <Pressable
              key={fp.id}
              onPress={() => onToggleDietPref(fp.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated,
                  borderColor: active ? palette.accentCyan : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.secondary,
                  { color: active ? palette.accentCyan : palette.textPrimary },
                ]}
              >
                {fp.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? <ErrorBanner message={error} onRetry={onFinish} /> : null}

      <View style={styles.row2}>
        <VitalButton label="Back" variant="secondary" onPress={onBack} style={{ flex: 1 }} />
        <VitalButton label="Build My Plan" loading={loading} onPress={onFinish} style={{ flex: 1 }} />
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  formGap: { gap: SPACING.md },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: "center",
  },
  row2: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 },
});
