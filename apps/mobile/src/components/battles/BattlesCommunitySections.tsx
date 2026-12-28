import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Award, ChevronRight, ShieldCheck, Users } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatCrewSprintDivision, formatLeaderboardCategory } from "@/src/lib/copy";
import { formatNumber, formatXPDelta } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface CrewCommunityPreview {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly description: string;
  readonly is_official?: boolean;
  readonly member_count?: number;
  readonly joined?: boolean;
  readonly active_sprint?: { readonly division: string; readonly title: string } | null;
}

interface BattlesCommunitySectionsProps {
  readonly achievements: readonly {
    readonly id: string;
    readonly name: string;
    readonly description: string;
    readonly xp_bonus: number;
    readonly unlocked: boolean;
  }[];
  readonly communities: readonly CrewCommunityPreview[];
  readonly busy: boolean;
  readonly onJoinCommunity: (id: string, name: string) => void;
  readonly onOpenCrews?: () => void;
}

export function BattlesCommunitySections({
  achievements,
  communities,
  busy,
  onJoinCommunity,
  onOpenCrews,
}: BattlesCommunitySectionsProps) {
  const { palette } = useTheme();

  return (
    <>
      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>VITAL Trophies</Text>
          <Award size={18} color={palette.accentAI} />
        </View>
        {achievements.length === 0 ? (
          <EmptyState
            title="No trophies listed yet"
            description="Check back after completing your first verified workout or consistency milestone."
            accent="ai"
          />
        ) : (
          achievements.map((a) => (
            <View key={a.id} style={[styles.rowBetween, { paddingVertical: 6 }]}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    TYPE.bodyStrong,
                    { color: a.unlocked ? palette.accentLimeText : palette.textPrimary },
                  ]}
                >
                  {a.name}
                  {a.unlocked ? " · Unlocked" : ""}
                </Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {a.description}
                </Text>
              </View>
              <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
                {formatXPDelta(a.xp_bonus)}
              </Text>
            </View>
          ))
        )}
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <Users size={18} color={palette.accentLimeText} />
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Crews &amp; Sprints</Text>
          </View>
          {onOpenCrews ? (
            <VitalButton
              testID="open-crews-btn"
              label="View Crew Sprints"
              variant="secondary"
              compact
              icon={<ChevronRight size={15} color={palette.textPrimary} />}
              onPress={onOpenCrews}
            />
          ) : null}
        </View>
        {communities.length === 0 ? (
          <EmptyState
            title="No crews available"
            description="Training crews and category communities will appear here once published."
          />
        ) : (
          communities.map((comm) => (
            <View key={comm.id} style={[styles.rowBetween, { paddingVertical: 6 }]}>
              <View style={{ flex: 1, paddingRight: 8, gap: 4 }}>
                <View style={styles.badgeRow}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{comm.name}</Text>
                  {comm.is_official ? (
                    <Badge
                      tone="lime"
                      label="Official"
                      icon={<ShieldCheck size={11} color={palette.accentLimeText} />}
                    />
                  ) : null}
                </View>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {formatLeaderboardCategory(comm.category)}
                  {comm.member_count !== undefined
                    ? ` · ${formatNumber(comm.member_count)} members`
                    : ""}
                  {comm.active_sprint
                    ? ` · ${formatCrewSprintDivision(comm.active_sprint.division)}`
                    : ""}
                </Text>
                <Text style={[TYPE.caption, { color: palette.textMuted }]}>{comm.description}</Text>
              </View>
              <VitalButton
                label={comm.joined ? "Joined" : "Join"}
                variant={comm.joined ? "ghost" : "secondary"}
                compact
                disabled={busy || Boolean(comm.joined)}
                onPress={() => onJoinCommunity(comm.id, comm.name)}
              />
            </View>
          ))
        )}
      </VitalSurface>
    </>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  badgeRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
