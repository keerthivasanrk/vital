import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Sparkles } from "lucide-react-native";
import {
  OnboardingStepOne,
  OnboardingStepTwo,
} from "@/src/components/auth/OnboardingSteps";
import { OnboardingStepThree } from "@/src/components/auth/OnboardingStepThree";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface OnboardingFlowProps {
  readonly onComplete: () => void;
}

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const { palette } = useTheme();
  const [onboardStep, setOnboardStep] = useState<1 | 2 | 3>(1);
  const [sex, setSex] = useState<"male" | "female" | "prefer_not_to_say">("male");
  const [heightCm, setHeightCm] = useState("175");
  const [weightKg, setWeightKg] = useState("74");
  const [waistCm, setWaistCm] = useState("81");
  const [activityLevel, setActivityLevel] = useState("moderately_active");
  const [objective, setObjective] = useState("muscle_building");
  const [secondaryObjs, setSecondaryObjs] = useState<string[]>(["calisthenics"]);
  const [gymAvailable, setGymAvailable] = useState(true);
  const [dietPref, setDietPref] = useState<string[]>(["indian_home"]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finishOnboarding(): Promise<void> {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const h = parseFloat(heightCm) || 175;
      const w = parseFloat(weightKg) || 74;
      const waist = parseFloat(waistCm) || 81;

      await vitalClient.submitOnboardingStage(1, { height_cm: h, biological_sex: sex });
      await vitalClient.submitOnboardingStage(4, {
        gym_available: gymAvailable,
        food_preferences: dietPref,
      });
      await vitalClient.submitOnboardingStage(5, {
        training_preferences: {
          [objective === "calisthenics" ? "calisthenics" : gymAvailable ? "gym" : "home"]:
            "beginner",
        },
      });
      await vitalClient.createGoal({
        primary_objective: objective,
        secondary_objectives: secondaryObjs.filter((s) => s !== objective),
        experience_level: "beginner",
      });
      await vitalClient.recordMeasurement({
        weight_kg: w,
        height_cm: h,
        waist_cm: waist,
        activity_level: activityLevel,
      });
      const style =
        objective === "calisthenics"
          ? "calisthenics"
          : objective === "running"
            ? "cardio"
            : gymAvailable
              ? "gym"
              : "home";
      await vitalClient.generateWorkout({ training_style: style, weekly_days: 4 });
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save personalization");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.brandRow}>
          <Sparkles size={18} color={palette.accentLimeText} />
          <Text style={[TYPE.caption, { color: palette.accentLimeText, letterSpacing: 1.2 }]}>
            STAGE {onboardStep} OF 3 · PERSONALIZATION
          </Text>
        </View>
        <Text style={[TYPE.hero, { color: palette.textPrimary }]}>
          {onboardStep === 1
            ? "Your starting point"
            : onboardStep === 2
              ? "What are we building?"
              : "Your daily rhythm"}
        </Text>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Every body and lifestyle is unique. VITAL calculates your targets deterministically—never
          guesswork.
        </Text>

        {onboardStep === 1 ? (
          <OnboardingStepOne
            sex={sex}
            onSelectSex={setSex}
            heightCm={heightCm}
            onChangeHeight={setHeightCm}
            weightKg={weightKg}
            onChangeWeight={setWeightKg}
            waistCm={waistCm}
            onChangeWaist={setWaistCm}
            onNext={() => setOnboardStep(2)}
          />
        ) : null}

        {onboardStep === 2 ? (
          <OnboardingStepTwo
            objective={objective}
            onSelectObjective={setObjective}
            secondaryObjs={secondaryObjs}
            onToggleSecondary={(val) =>
              setSecondaryObjs((prev) =>
                prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]
              )
            }
            onBack={() => setOnboardStep(1)}
            onNext={() => setOnboardStep(3)}
          />
        ) : null}

        {onboardStep === 3 ? (
          <OnboardingStepThree
            gymAvailable={gymAvailable}
            onSelectGymAvailable={setGymAvailable}
            activityLevel={activityLevel}
            onSelectActivityLevel={setActivityLevel}
            dietPref={dietPref}
            onToggleDietPref={(id) =>
              setDietPref((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
            }
            error={error}
            loading={loading}
            onBack={() => setOnboardStep(2)}
            onFinish={() => void finishOnboarding()}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: SPACING.xxl, gap: SPACING.lg },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8 },
});
