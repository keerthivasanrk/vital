import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Flame, Sparkles, Trophy, Users } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CrewSprint } from "@/src/lib/api";
import { formatCrewSprintDivision } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const DIVISION_STEPS = ["Open", "Bronze", "Silver", "Gold"] as const;

interface CrewSprintCardProps {
  readonly sprint: CrewSprint;
  readonly onOpenPulseFeed: (communityId: string) => void;
}

export function CrewSprintCard({ sprint, onOpenPulseFeed }: CrewSprintCardProps) {
  const { palette } = useTheme();
  const divisions = sprint.divisions.length > 0 ? sprint.divisions : DIVISION_STEPS;
  const pct =
    sprint.target_score > 0
      ? Math.min(100, Math.round((sprint.team_points / sprint.target_score) * 100))
      : 0;

  return (
    <VitalSurface testID="crew-sprint-card" elevated style={{ gap: SPACING.md }}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{sprint.title}</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {sprint.start_date} – {sprint.end_date} · Cooperative Crew Sprint
          </Text>
        </View>
        <Badge
          testID="crew-sprint-division-badge"
          tone="lime"
          label={formatCrewSprintDivision(sprint.division)}
          icon={<Trophy size={12} color={palette.accentLimeText} />}
        />
      </View>

      <View style={styles.divisionsRow}>
        {divisions.map((div) => {
          const active = div.toLowerCase() === sprint.division.toLowerCase();
          return (
            <View
              key={div}
              style={[
                styles.divPill,
                {
                  backgroundColor: active ? palette.accentLimeSoft : palette.surface,
                  borderColor: active ? palette.accentLimeText : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  {
                    color: active ? palette.accentLimeText : palette.textSecondary,
                    fontWeight: active ? "700" : "500",
                  },
                ]}
              >
                {formatCrewSprintDivision(div)}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricTile}>
          <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.accentLimeText }]}>
            {formatNumber(sprint.team_points, { decimals: 1 })}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Cooperative Points</Text>
        </View>
        <View style={styles.metricTile}>
          <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.accentCyan }]}>
            {formatNumber(sprint.team_healthy_days)}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Team Healthy Days</Text>
        </View>
      </View>

      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Crew Sprint goal progress"
        accessibilityValue={{ min: 0, max: 100, now: pct }}
        style={[styles.progressTrack, { backgroundColor: palette.surface }]}
      >
        <View
          style={[
            styles.progressFill,
            { width: `${pct}%`, backgroundColor: palette.accentLime },
          ]}
        />
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        Every healthy day, movement session, hydration check-in, and recovery day lifts your crew together.
      </Text>

      <View style={{ gap: SPACING.xs + 2 }}>
        <View style={styles.subHeader}>
          <Users size={14} color={palette.accentCyan} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Top Contributors</Text>
        </View>
        {sprint.entries.length === 0 ? (
          <EmptyState
            title="Sprint ready for your crew"
            description="Complete any workout, meal, hydration, or recovery check-in to contribute cooperative points."
          />
        ) : (
          sprint.entries.map((entry) => (
            <View key={entry.user_id} style={styles.entryRow}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {formatNumber(entry.rank)}. {entry.display_name}
                </Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {formatNumber(entry.healthy_days)} healthy day(s)
                </Text>
              </View>
              <View style={styles.pointsRow}>
                <Flame size={14} color={palette.accentLimeText} />
                <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                  {formatNumber(entry.points, { decimals: 1 })} pts
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      <VitalButton
        testID="open-crew-pulse-btn"
        label="View Crew Feed in Pulse"
        variant="secondary"
        compact
        icon={<Sparkles size={15} color={palette.accentCyan} />}
        onPress={() => onOpenPulseFeed(sprint.community_id)}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  divisionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  divPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  metricsRow: { flexDirection: "row", justifyContent: "space-around", gap: 12 },
  metricTile: { alignItems: "center", gap: 2 },
  progressTrack: { height: 8, borderRadius: RADII.pill, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: RADII.pill },
  subHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 4,
  },
  pointsRow: { flexDirection: "row", alignItems: "center", gap: 4 },
});
