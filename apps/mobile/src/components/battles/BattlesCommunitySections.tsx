import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Award, Users } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatLeaderboardCategory } from "@/src/lib/copy";
import { formatXPDelta } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface BattlesCommunitySectionsProps {
  readonly achievements: readonly {
    readonly id: string;
    readonly name: string;
    readonly description: string;
    readonly xp_bonus: number;
    readonly unlocked: boolean;
  }[];
  readonly communities: readonly {
    readonly id: string;
    readonly name: string;
    readonly category: string;
    readonly description: string;
  }[];
  readonly busy: boolean;
  readonly onJoinCommunity: (id: string, name: string) => void;
}

export function BattlesCommunitySections({
  achievements,
  communities,
  busy,
  onJoinCommunity,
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
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Communities</Text>
          <Users size={18} color={palette.accentLimeText} />
        </View>
        {communities.length === 0 ? (
          <EmptyState
            title="No communities available"
            description="Training crews and category communities will appear here once published."
          />
        ) : (
          communities.map((comm) => (
            <View key={comm.id} style={[styles.rowBetween, { paddingVertical: 6 }]}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{comm.name}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {formatLeaderboardCategory(comm.category)} · {comm.description}
                </Text>
              </View>
              <VitalButton
                label="Join"
                variant="secondary"
                compact
                disabled={busy}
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
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
