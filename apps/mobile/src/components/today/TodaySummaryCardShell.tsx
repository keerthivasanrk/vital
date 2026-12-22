import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { Card } from "@/src/components/ui/Card";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type AuraDomain,
  getAuraDomainTokens,
  RADII,
  SPACING,
  TABULAR_NUMS,
  TYPE,
} from "@/src/theme/tokens";

export interface TodaySummaryCardShellProps {
  readonly testID?: string;
  readonly domain: Exclude<AuraDomain, "vita" | "rest">;
  readonly title: string;
  readonly headerA11yLabel: string;
  readonly icon: React.ReactNode;
  readonly onOpenSection: () => void;
  readonly headline: React.ReactNode;
  readonly subtext: string;
  readonly progressLabel: string;
  readonly progressRatio: number;
  readonly children: React.ReactNode;
}

export function TodaySummaryCardShell({
  testID,
  domain,
  title,
  headerA11yLabel,
  icon,
  onOpenSection,
  headline,
  subtext,
  progressLabel,
  progressRatio,
  children,
}: TodaySummaryCardShellProps) {
  const { palette } = useTheme();
  const domainTokens = getAuraDomainTokens(palette.mode, domain);
  const pct = Math.round(Math.max(0, Math.min(1, progressRatio)) * 100);

  return (
    <Card testID={testID} variant="standard" domain={domain}>
      <View style={styles.cardBody}>
        <Pressable
          onPress={onOpenSection}
          accessibilityRole="button"
          accessibilityLabel={headerA11yLabel}
          style={styles.headerRow}
        >
          <View style={styles.titleRow}>
            {icon}
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{title}</Text>
          </View>
          <ChevronRight size={18} color={palette.textSecondary} />
        </Pressable>

        <View style={styles.metricBlock}>
          {headline}
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
            {subtext}
          </Text>
        </View>

        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={progressLabel}
          accessibilityValue={{ min: 0, max: 100, now: pct }}
          style={[styles.barTrack, { backgroundColor: palette.surfaceElevated }]}
        >
          <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: domainTokens.accent }]} />
        </View>

        {children}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  cardBody: { gap: SPACING.md },
  headerRow: {
    minHeight: 44,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flexShrink: 1 },
  metricBlock: { gap: 2 },
  barTrack: { height: 7, width: "100%", borderRadius: RADII.pill, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: RADII.pill },
});
