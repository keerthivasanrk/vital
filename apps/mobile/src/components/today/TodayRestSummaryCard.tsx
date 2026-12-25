import React from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Moon } from "lucide-react-native";
import { TodaySummaryCardShell } from "@/src/components/today/TodaySummaryCardShell";
import { SecondaryButton } from "@/src/components/ui/Button";
import { useTheme } from "@/src/context/ThemeContext";
import type { RecoveryOverviewResponse } from "@/src/lib/api";
import { formatReadinessBand } from "@/src/lib/copy";
import { getAuraDomainTokens, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface TodayRestSummaryCardProps {
  readonly recovery?: RecoveryOverviewResponse | null;
}

export function TodayRestSummaryCard({ recovery }: TodayRestSummaryCardProps) {
  const router = useRouter();
  const { palette } = useTheme();
  const restTokens = getAuraDomainTokens(palette.mode, "rest");

  const readiness = recovery?.today_readiness ?? null;
  const latestSleep = recovery?.recent_sleep_logs?.[0] ?? null;
  const avgSleep = recovery?.sleep_summary?.avg_duration_hours ?? null;
  const isPlannedRest = Boolean(recovery?.is_planned_recovery_day);

  let headlineNode: React.ReactNode;
  let subtext: string;
  let progressRatio = 0;

  if (readiness) {
    headlineNode = (
      <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
        {readiness.score}{" "}
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          / 100 · {formatReadinessBand(readiness.band)}
        </Text>
      </Text>
    );
    subtext = latestSleep
      ? `${latestSleep.duration_hours.toFixed(1)} h sleep logged · AASM 7–9 h`
      : readiness.recommendation;
    progressRatio = Math.max(0, Math.min(1, readiness.score / 100));
  } else if (latestSleep || avgSleep !== null) {
    const hours = latestSleep?.duration_hours ?? avgSleep ?? 0;
    headlineNode = (
      <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
        {hours.toFixed(1)} h{" "}
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>sleep</Text>
      </Text>
    );
    subtext = isPlannedRest
      ? "Planned Recovery Day active · 100% Momentum"
      : "AASM 7.0–9.0 h target · Morning readiness open";
    progressRatio = Math.max(0, Math.min(1, hours / 8));
  } else {
    headlineNode = (
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
        {isPlannedRest ? "Planned Recovery Day" : "Readiness & Sleep Check-in"}
      </Text>
    );
    subtext = isPlannedRest
      ? "Rest protects long-term Rhythm · 100% Momentum"
      : "Log sleep (AASM 7–9 h) and morning readiness";
    progressRatio = isPlannedRest ? 1 : 0;
  }

  return (
    <TodaySummaryCardShell
      testID="summary-rest-card"
      domain="rest"
      title="REST · Readiness & Sleep"
      headerA11yLabel="Open REST sleep and readiness"
      icon={<Moon size={18} color={restTokens.accent} />}
      onOpenSection={() => router.push("/rest")}
      headline={headlineNode}
      subtext={subtext}
      progressLabel="Recovery readiness"
      progressRatio={progressRatio}
    >
      <View>
        <SecondaryButton
          label={readiness ? "Open Rest" : "Check Readiness"}
          compact
          onPress={() => router.push("/rest")}
        />
      </View>
    </TodaySummaryCardShell>
  );
}
