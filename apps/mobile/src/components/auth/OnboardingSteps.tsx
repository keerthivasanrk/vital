import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const GOALS = [
  { id: "muscle_building", label: "Build Muscle" },
  { id: "weight_loss", label: "Lose Weight" },
  { id: "weight_gain", label: "Gain Weight" },
  { id: "calisthenics", label: "Calisthenics" },
  { id: "running", label: "Running & Cardio" },
  { id: "general_fitness", label: "Healthy Lifestyle" },
] as const;

const SECONDARY = [
  { id: "calisthenics", label: "Learn Calisthenics" },
  { id: "improve_flexibility", label: "Flexibility & Yoga" },
  { id: "running", label: "Endurance" },
  { id: "develop_healthy_eating_habits", label: "Healthy Eating" },
] as const;

interface Step1Props {
  readonly sex: "male" | "female" | "prefer_not_to_say";
  readonly onSelectSex: (val: "male" | "female" | "prefer_not_to_say") => void;
  readonly heightCm: string;
  readonly onChangeHeight: (val: string) => void;
  readonly weightKg: string;
  readonly onChangeWeight: (val: string) => void;
  readonly waistCm: string;
  readonly onChangeWaist: (val: string) => void;
  readonly onNext: () => void;
}

export function OnboardingStepOne({
  sex,
  onSelectSex,
  heightCm,
  onChangeHeight,
  weightKg,
  onChangeWeight,
  waistCm,
  onChangeWaist,
  onNext,
}: Step1Props) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={styles.formGap}>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        PHYSIOLOGICAL REFERENCE (OPTIONAL)
      </Text>
      <View style={styles.chipRow}>
        {(
          [
            { id: "male", label: "Male" },
            { id: "female", label: "Female" },
            { id: "prefer_not_to_say", label: "Neutral / Skip" },
          ] as const
        ).map((item) => {
          const active = sex === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => onSelectSex(item.id)}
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
                  { color: active ? palette.accentLimeText : palette.textPrimary, fontWeight: "600" },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.row3}>
        <View style={styles.metricCol}>
          <VitalInput label="Height (cm)" value={heightCm} onChangeText={onChangeHeight} keyboardType="numeric" />
        </View>
        <View style={styles.metricCol}>
          <VitalInput label="Weight (kg)" value={weightKg} onChangeText={onChangeWeight} keyboardType="numeric" />
        </View>
        <View style={styles.metricCol}>
          <VitalInput label="Waist (cm)" value={waistCm} onChangeText={onChangeWaist} keyboardType="numeric" />
        </View>
      </View>
      <VitalButton label="Continue" onPress={onNext} />
    </VitalSurface>
  );
}

interface Step2Props {
  readonly objective: string;
  readonly onSelectObjective: (val: string) => void;
  readonly secondaryObjs: readonly string[];
  readonly onToggleSecondary: (val: string) => void;
  readonly onBack: () => void;
  readonly onNext: () => void;
}

export function OnboardingStepTwo({
  objective,
  onSelectObjective,
  secondaryObjs,
  onToggleSecondary,
  onBack,
  onNext,
}: Step2Props) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={styles.formGap}>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>PRIMARY OBJECTIVE</Text>
      <View style={styles.chipRow}>
        {GOALS.map((g) => {
          const active = objective === g.id;
          return (
            <Pressable
              key={g.id}
              onPress={() => onSelectObjective(g.id)}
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
                  { color: active ? palette.accentLimeText : palette.textPrimary, fontWeight: "600" },
                ]}
              >
                {g.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[TYPE.caption, { color: palette.textSecondary, marginTop: 4 }]}>
        SECONDARY INTERESTS (MULTI-SELECT)
      </Text>
      <View style={styles.chipRow}>
        {SECONDARY.map((s) => {
          const active = secondaryObjs.includes(s.id);
          return (
            <Pressable
              key={s.id}
              onPress={() => onToggleSecondary(s.id)}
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
              <Text style={[TYPE.secondary, { color: active ? palette.accentCyan : palette.textPrimary }]}>
                {s.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.row2}>
        <VitalButton label="Back" variant="secondary" onPress={onBack} style={{ flex: 1 }} />
        <VitalButton label="Continue" onPress={onNext} style={{ flex: 1 }} />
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
  row3: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metricCol: { flex: 1, minWidth: 96 },
});
