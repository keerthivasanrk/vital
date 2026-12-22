import React from "react";
import { StyleSheet, Text, View } from "react-native";
import LottieView from "lottie-react-native";
import { Droplets, Sparkles, StretchHorizontal } from "lucide-react-native";
import momentumCelebrateAnimation from "@/src/assets/lottie/momentum-celebrate.json";
import { StepShell } from "@/src/components/onboarding/StepShell";
import { Badge, Card, PrimaryButton } from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import type { FirstWinChoice, FirstWinResponse } from "@/src/lib/api";
import { formatXP } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface OnboardingFirstWinStepProps {
  readonly firstWin: FirstWinResponse | null;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onBack: () => void;
  readonly onClaimFirstWin: (choice: FirstWinChoice) => void;
  readonly onEnterToday: () => void;
  readonly onSkip: () => void;
}

export function OnboardingFirstWinStep({
  firstWin,
  error,
  saving,
  onBack,
  onClaimFirstWin,
  onEnterToday,
  onSkip,
}: OnboardingFirstWinStepProps) {
  const { palette, reducedMotion } = useTheme();
  const xpBadgeLabel = firstWin
    ? firstWin.awarded
      ? `+${firstWin.xp_awarded} VITAL XP`
      : formatXP(firstWin.total_xp)
    : "+15 VITAL XP";

  return (
    <StepShell
      step={13}
      title={i18n.t("auraPlan.firstWinTitle")}
      subtitle="Start your Aura Rhythm with one calm, effortless action—no pressure."
      whyWeAsk="A small immediate check-in unlocks your Today schedule and awards your first +15 VITAL XP."
      error={error}
      primaryLoading={saving}
      hidePrimary={!firstWin}
      primaryLabel="Enter Today"
      onPrimary={onEnterToday}
      secondaryLabel={firstWin ? undefined : "Skip for now"}
      onSecondary={firstWin ? undefined : onSkip}
      onBack={firstWin ? undefined : onBack}
    >
      {firstWin ? (
        <Card testID="first-win-celebration-card" variant="hero" domain="vita" style={styles.celebrateCard}>
          <View style={styles.lottieBox}>
            <LottieView
              testID="first-win-celebrate-lottie"
              source={momentumCelebrateAnimation}
              autoPlay={!reducedMotion}
              loop={false}
              progress={reducedMotion ? 1 : undefined}
              style={styles.lottie}
            />
          </View>

          <Badge
            testID="first-win-xp-badge"
            tone="lime"
            icon={<Sparkles size={13} color={palette.accentLimeText} />}
            label={xpBadgeLabel}
          />

          <Text accessibilityRole="header" style={[TYPE.h2, { color: palette.textPrimary }]}>
            Aura Rhythm Started
          </Text>
          <Text style={[TYPE.body, { color: palette.textSecondary }]}>{firstWin.message}</Text>
          <Text style={[TYPE.caption, { color: palette.accentCyan }]}>
            Level {firstWin.level} · {firstWin.title} · {formatXP(firstWin.total_xp)}
          </Text>
        </Card>
      ) : (
        <View style={styles.choices}>
          <Card variant="standard" domain="flow" style={styles.choiceCard}>
            <View style={styles.choiceHead}>
              <Droplets size={20} color={palette.accentCyan} />
              <Text style={[TYPE.h3, { color: palette.textPrimary, flex: 1 }]}>
                {i18n.t("auraPlan.firstWinWater")}
              </Text>
            </View>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              Hydrate right now to log +250 ml toward today&apos;s Flow target and earn +15 VITAL XP.
            </Text>
            <PrimaryButton
              testID="first-win-water-btn"
              label="Log first glass (+250 ml)"
              loading={saving}
              onPress={() => onClaimFirstWin("log_water")}
            />
          </Card>

          <Card variant="standard" domain="train" style={styles.choiceCard}>
            <View style={styles.choiceHead}>
              <StretchHorizontal size={20} color={palette.accentLimeText} />
              <Text style={[TYPE.h3, { color: palette.textPrimary, flex: 1 }]}>
                {i18n.t("auraPlan.firstWinMobility")}
              </Text>
            </View>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              Shoulder rolls, neck release, and 5 slow breaths—gentle movement to earn +15 VITAL XP.
            </Text>
            <PrimaryButton
              testID="first-win-mobility-btn"
              label="Complete 2-min mobility starter"
              loading={saving}
              onPress={() => onClaimFirstWin("mobility_starter")}
            />
          </Card>
        </View>
      )}
    </StepShell>
  );
}

const styles = StyleSheet.create({
  choices: { gap: SPACING.md },
  choiceCard: { gap: SPACING.sm },
  choiceHead: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  celebrateCard: { gap: SPACING.md, alignItems: "flex-start" },
  lottieBox: { alignSelf: "center" },
  lottie: { width: 120, height: 120 },
});
