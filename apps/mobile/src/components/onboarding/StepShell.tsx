import React, { useEffect } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { Info } from "lucide-react-native";
import { TOTAL_ONBOARDING_STEPS } from "@/src/components/onboarding/onboardingTypes";
import { Banner, PrimaryButton, SecondaryButton } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { MOTION_DURATION } from "@/src/lib/motion";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface StepShellProps {
  readonly step: number;
  readonly totalSteps?: number;
  readonly title: string;
  readonly subtitle?: string;
  readonly whyWeAsk: string;
  readonly error?: string | null;
  readonly onRetry?: () => void;
  readonly primaryLabel?: string;
  readonly onPrimary?: () => void;
  readonly primaryLoading?: boolean;
  readonly primaryDisabled?: boolean;
  readonly secondaryLabel?: string;
  readonly onSecondary?: () => void;
  readonly secondaryDisabled?: boolean;
  readonly onBack?: () => void;
  readonly backDisabled?: boolean;
  readonly hidePrimary?: boolean;
  readonly children: React.ReactNode;
}

export function StepShell(props: StepShellProps) {
  const { palette, reducedMotion } = useTheme();
  const safeTotal = Math.max(1, props.totalSteps ?? TOTAL_ONBOARDING_STEPS);
  const progressPct = Math.round(Math.max(0, Math.min(100, (props.step / safeTotal) * 100)));
  const progressSv = useSharedValue(progressPct);

  useEffect(() => {
    progressSv.set(
      reducedMotion ? progressPct : withTiming(progressPct, { duration: MOTION_DURATION.normal })
    );
  }, [progressPct, progressSv, reducedMotion]);

  const barStyle = useAnimatedStyle(() => ({ width: `${progressSv.value}%` }));
  const stepLabel = i18n.t("onboarding.stepCounter", { current: props.step, total: safeTotal });

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.headerBlock}>
            <Text testID="onboarding-step-counter" style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
              {stepLabel}
            </Text>

            <View
              testID="onboarding-progress-bar"
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={stepLabel}
              accessibilityValue={{ min: 0, max: 100, now: progressPct }}
              style={[styles.progressTrack, { backgroundColor: palette.surfaceElevated }]}
            >
              <Animated.View style={[styles.progressFill, { backgroundColor: palette.accentLime }, barStyle]} />
            </View>

            <Text accessibilityRole="header" style={[TYPE.h1, { color: palette.textPrimary }]}>{props.title}</Text>
            {props.subtitle ? <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{props.subtitle}</Text> : null}

            <View style={[styles.whyBox, { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle }]}>
              <Info size={16} color={palette.accentCyan} style={styles.whyIcon} />
              <View style={styles.whyTextWrap}>
                <Text style={[TYPE.caption, { color: palette.accentCyan, fontWeight: "700" }]}>Why we ask this</Text>
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{props.whyWeAsk}</Text>
              </View>
            </View>
          </View>

          {props.error ? (
            <Banner tone="error" message={props.error} actionLabel={props.onRetry ? i18n.t("common.retry") : undefined} onAction={props.onRetry} />
          ) : null}

          <View style={styles.body}>{props.children}</View>

          <View style={styles.footer}>
            {props.onBack ? (
              <SecondaryButton testID="onboarding-back-btn" label={i18n.t("onboarding.back")} disabled={props.backDisabled || props.primaryLoading} onPress={props.onBack} style={styles.secondaryBtn} />
            ) : null}
            {props.secondaryLabel && props.onSecondary ? (
              <SecondaryButton testID="onboarding-skip-btn" label={props.secondaryLabel} disabled={props.secondaryDisabled || props.primaryLoading} onPress={props.onSecondary} style={styles.secondaryBtn} />
            ) : null}
            {!props.hidePrimary && props.onPrimary ? (
              <PrimaryButton testID="onboarding-continue-btn" label={props.primaryLabel ?? i18n.t("onboarding.continue")} loading={props.primaryLoading} disabled={props.primaryDisabled} onPress={props.onPrimary} style={styles.primaryBtn} />
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.lg, paddingBottom: SPACING.xxxl },
  headerBlock: { gap: SPACING.sm },
  progressTrack: { height: 7, borderRadius: RADII.pill, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: RADII.pill },
  whyBox: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.sm, padding: SPACING.md, borderRadius: RADII.md, borderWidth: 1, marginTop: SPACING.xs },
  whyIcon: { marginTop: 2 },
  whyTextWrap: { flex: 1, gap: 2 },
  body: { gap: SPACING.md },
  footer: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm, paddingTop: SPACING.sm },
  secondaryBtn: { flexGrow: 1, minWidth: 112 },
  primaryBtn: { flexGrow: 2, minWidth: 160 },
});
