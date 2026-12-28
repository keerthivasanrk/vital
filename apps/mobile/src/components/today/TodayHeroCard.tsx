import React, { useEffect, useRef } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import LottieView from "lottie-react-native";
import { Flame, Info, Trophy } from "lucide-react-native";
import momentumCelebrateAnimation from "@/src/assets/lottie/momentum-celebrate.json";
import { resolveXpRankTitle } from "@/src/components/today/todayHelpers";
import { TodayRhythmQuickBar } from "@/src/components/today/TodayRhythmQuickBar";
import type { TodayGamificationProfile } from "@/src/components/today/useTodayState";
import { Badge } from "@/src/components/ui/Badge";
import { Card } from "@/src/components/ui/Card";
import { NumberTicker } from "@/src/components/ui/NumberTicker";
import { ProgressRing, type ProgressRingSegment } from "@/src/components/ui/ProgressRing";
import { Skeleton, SkeletonGroup } from "@/src/components/ui/Skeleton";
import { useTheme } from "@/src/context/ThemeContext";
import type { RhythmSummaryResponse } from "@/src/lib/api";
import { formatXP } from "@/src/lib/format";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface TodayHeroCardProps {
  readonly gamif: TodayGamificationProfile | null;
  readonly primaryStreak: number;
  readonly graceDaysRemaining: number;
  readonly loading: boolean;
  readonly isRestDay: boolean;
  readonly momentumPct: number;
  readonly segments: readonly ProgressRingSegment[];
  readonly completedCount: number;
  readonly scheduleCount: number;
  readonly rhythm?: RhythmSummaryResponse | null;
  readonly applyingRecoveryPass?: boolean;
  readonly onUseRecoveryPass?: () => void;
  readonly onOpenFlexCard?: () => void;
  readonly onOpenMomentumInfo: () => void;
}

export function TodayHeroCard({
  gamif, primaryStreak, graceDaysRemaining, loading, isRestDay, momentumPct,
  segments, completedCount, scheduleCount, rhythm, applyingRecoveryPass,
  onUseRecoveryPass, onOpenFlexCard, onOpenMomentumInfo,
}: TodayHeroCardProps) {
  const { palette, reducedMotion } = useTheme();
  const { fontScale } = useWindowDimensions();
  const compactRowStack = fontScale >= 1.5;

  const clampedRatio = Math.max(0, Math.min(1, Number.isFinite(momentumPct) ? momentumPct : 0));
  const momentumPercent = Math.round(clampedRatio * 100);
  const momentumComplete = !loading && momentumPercent >= 100;

  const hasCelebratedRef = useRef(false);
  useEffect(() => {
    if (loading) return;
    if (momentumComplete && !hasCelebratedRef.current) {
      hasCelebratedRef.current = true;
      triggerHaptic("success");
    } else if (!momentumComplete) {
      hasCelebratedRef.current = false;
    }
  }, [loading, momentumComplete]);

  const level = gamif?.level ?? 1;
  const totalXp = gamif?.total_xp ?? 0;
  const rankTitle = resolveXpRankTitle(totalXp, gamif?.rank_title ?? gamif?.title);
  const rhythmLabel =
    graceDaysRemaining > 0
      ? `Rhythm: ${primaryStreak}d · ${graceDaysRemaining} grace`
      : `Rhythm: ${primaryStreak}d`;

  return (
    <View style={styles.container}>
      <View style={styles.statusStrip}>
        <Badge
          tone="lime"
          icon={<Trophy size={13} color={palette.accentLimeText} />}
          label={`Level ${level} · ${rankTitle}`}
        />
        <View
          accessible
          accessibilityRole="text"
          style={[
            styles.xpPill,
            { backgroundColor: palette.accentAISoft, borderColor: palette.accentAI },
          ]}
        >
          <Text
            maxFontSizeMultiplier={2.2}
            style={[TYPE.caption, TABULAR_NUMS, styles.xpText, { color: palette.accentAIText }]}
          >
            {formatXP(totalXp)}
          </Text>
        </View>
        <Badge
          tone="cyan"
          icon={<Flame size={13} color={palette.accentCyan} />}
          label={rhythmLabel}
        />
      </View>

      {loading ? (
        <Card variant="hero" testID="today-hero-skeleton">
          <View style={styles.skeletonRow}>
            <Skeleton variant="circle" width={104} height={104} />
            <View style={styles.skeletonText}>
              <SkeletonGroup lines={3} />
            </View>
          </View>
        </Card>
      ) : (
        <>
          <Card
            testID="today-hero-card"
            variant="hero"
            onPress={onOpenMomentumInfo}
            accessibilityLabel={`Today's Momentum ${momentumPercent} percent. Tap for domain breakdown.`}
            accessibilityHint="Opens Momentum breakdown across Fuel, Flow, Train, and Rest"
          >
            <View
              style={[
                styles.heroContent,
                {
                  flexDirection: compactRowStack ? "column" : "row",
                  alignItems: compactRowStack ? "stretch" : "center",
                },
              ]}
            >
              <View style={[styles.ringSlot, compactRowStack ? styles.centeredRing : undefined]}>
                <ProgressRing
                  testID="today-momentum-ring"
                  size={104}
                  strokeWidth={10}
                  progress={clampedRatio}
                  segments={segments}
                />
                <View pointerEvents="none" style={styles.ringCenter}>
                  <NumberTicker testID="today-momentum-ticker" value={momentumPercent} suffix="%" style={[TYPE.h3, { color: palette.textPrimary }]} />
                  <Text maxFontSizeMultiplier={1.6} style={[TYPE.caption, { color: palette.textSecondary }]}>
                    Momentum
                  </Text>
                </View>
                {momentumComplete ? (
                  <View pointerEvents="none" style={styles.lottieWrap}>
                    <LottieView
                      testID="momentum-celebrate-lottie"
                      source={momentumCelebrateAnimation}
                      autoPlay={!reducedMotion}
                      loop={false}
                      progress={reducedMotion ? 1 : undefined}
                      style={styles.lottie}
                    />
                  </View>
                ) : null}
              </View>

              <View style={styles.heroDetails}>
                <View style={styles.eyebrowRow}>
                  <Text style={[TYPE.caption, styles.eyebrow, { color: palette.accentLimeText }]}>
                    TODAY&apos;S MOMENTUM
                  </Text>
                  <Info size={16} color={palette.textSecondary} />
                </View>
                <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
                  {isRestDay
                    ? "Planned Recovery Day"
                    : `${completedCount} of ${scheduleCount} missions complete`}
                </Text>
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                  {isRestDay
                    ? "Recovery protects long-term consistency."
                    : momentumComplete
                      ? "All scheduled focus areas wrapped for today."
                      : `${Math.max(0, scheduleCount - completedCount)} activities remaining today · Tap for breakdown`}
                </Text>
              </View>
            </View>
          </Card>

          <TodayRhythmQuickBar
            rhythm={rhythm}
            graceDaysRemaining={graceDaysRemaining}
            applyingRecoveryPass={applyingRecoveryPass}
            onUseRecoveryPass={onUseRecoveryPass}
            onOpenFlexCard={onOpenFlexCard}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  statusStrip: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.xs + 2 },
  xpPill: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 1,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  xpText: { fontWeight: "700" },
  skeletonRow: { flexDirection: "row", alignItems: "center", gap: SPACING.lg },
  skeletonText: { flex: 1 },
  heroContent: { gap: SPACING.lg },
  ringSlot: { position: "relative", alignItems: "center", justifyContent: "center" },
  centeredRing: { alignSelf: "center" },
  ringCenter: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  lottieWrap: {
    position: "absolute",
    top: -14,
    right: -14,
    bottom: -14,
    left: -14,
    alignItems: "center",
    justifyContent: "center",
  },
  lottie: { width: 132, height: 132 },
  heroDetails: { flex: 1, gap: SPACING.xs },
  eyebrowRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  eyebrow: { letterSpacing: 0.8, fontWeight: "700" },
});
