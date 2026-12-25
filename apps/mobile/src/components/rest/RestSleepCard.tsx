import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { BedDouble } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { SleepLogItem, SleepSummary } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import { getAuraDomainTokens, RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface RestSleepCardProps {
  readonly summary: SleepSummary | null;
  readonly logs: readonly SleepLogItem[];
  readonly onOpenLogSleep: () => void;
}

const CHART_HEIGHT = 96;
const MAX_CHART_HOURS = 10;

export function RestSleepCard({ summary, logs, onOpenLogSleep }: RestSleepCardProps) {
  const { palette } = useTheme();
  const restTokens = getAuraDomainTokens(palette.mode, "rest");
  const aasmMin = summary?.aasm_min_hours ?? 7.0;
  const aasmMax = summary?.aasm_max_hours ?? 9.0;
  const windowBottom = Math.round((aasmMin / MAX_CHART_HOURS) * CHART_HEIGHT);
  const windowHeight = Math.round(((aasmMax - aasmMin) / MAX_CHART_HOURS) * CHART_HEIGHT);
  const recentSeven = [...logs].slice(0, 7).reverse();

  return (
    <VitalSurface style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <BedDouble size={18} color={restTokens.accent} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{i18n.t("rest.sleepTitle")}</Text>
        </View>
        <Badge tone="ai" label={i18n.t("rest.aasmTarget")} />
      </View>

      {summary && summary.count > 0 ? (
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>7-Day Average</Text>
            <Text style={[TYPE.h3, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {summary.avg_duration_hours !== null ? `${summary.avg_duration_hours.toFixed(1)} h` : "--"}
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>In AASM Window</Text>
            <Text style={[TYPE.h3, TABULAR_NUMS, { color: restTokens.accent }]}>
              {summary.within_target_count}/{summary.count}
            </Text>
          </View>
          {summary.consistency_label ? (
            <View style={styles.statBox}>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Bedtime Spread</Text>
              <Text style={[TYPE.callout, TABULAR_NUMS, { color: palette.textPrimary }]}>
                {summary.bedtime_spread_minutes ?? 0} min
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {recentSeven.length === 0 ? (
        <EmptyState
          title="No sleep logs yet"
          description={i18n.t("rest.emptySleep")}
          actionLabel={i18n.t("rest.logSleep")}
          onAction={onOpenLogSleep}
          accent="ai"
        />
      ) : (
        <View testID="rest-sleep-chart" style={styles.chartWrap}>
          <View
            pointerEvents="none"
            style={[
              styles.aasmBand,
              {
                bottom: windowBottom + 20,
                height: windowHeight,
                backgroundColor: restTokens.soft,
                borderColor: restTokens.accent,
              },
            ]}
          />
          <View style={styles.barsRow}>
            {recentSeven.map((night) => {
              const barHeight = Math.max(
                8,
                Math.min(CHART_HEIGHT, Math.round((night.duration_hours / MAX_CHART_HOURS) * CHART_HEIGHT))
              );
              const barColor = night.within_aasm_target ? restTokens.accent : palette.warning;
              return (
                <View
                  key={night.id}
                  accessible
                  accessibilityLabel={`${night.log_date}: ${night.duration_hours.toFixed(1)} hours`}
                  style={styles.barCol}
                >
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                    {night.duration_hours.toFixed(1)}
                  </Text>
                  <View style={[styles.barTrack, { height: CHART_HEIGHT }]}>
                    <View style={[styles.barFill, { height: barHeight, backgroundColor: barColor }]} />
                  </View>
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textMuted }]}>
                    {night.log_date.slice(5)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      <VitalButton
        testID="rest-open-sleep-btn"
        label={i18n.t("rest.logSleep")}
        variant="secondary"
        compact
        onPress={onOpenLogSleep}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  titleWrap: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.md },
  statBox: { gap: 2 },
  chartWrap: { position: "relative", paddingTop: SPACING.sm },
  aasmBand: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderStyle: "dashed",
  },
  barsRow: { flexDirection: "row", alignItems: "flex-end", gap: SPACING.sm },
  barCol: { flex: 1, alignItems: "center", gap: 4 },
  barTrack: { width: "100%", maxWidth: 26, justifyContent: "flex-end", alignItems: "center" },
  barFill: { width: "100%", borderRadius: RADII.sm },
});
