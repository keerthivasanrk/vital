import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ShieldCheck, Trophy } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { LeaderboardEntryV2, LeaderboardScope } from "@/src/lib/api";
import {
  formatBattleVerificationTier,
  formatLeaderboardCategory,
  formatLeaderboardScope,
  type LeaderboardCategory,
} from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const LEADERBOARD_CATEGORIES: readonly LeaderboardCategory[] = [
  "consistency",
  "walking",
  "calisthenics",
  "nutrition",
];

const LEADERBOARD_SCOPES: readonly LeaderboardScope[] = ["friends", "city", "global"];

interface LeaderboardSectionCardProps {
  readonly category: LeaderboardCategory;
  readonly onSelectCategory: (cat: LeaderboardCategory) => void;
  readonly scope: LeaderboardScope;
  readonly onSelectScope: (scope: LeaderboardScope) => void;
  readonly verifiedOnly: boolean;
  readonly onToggleVerifiedOnly: (val: boolean) => void;
  readonly entries: readonly LeaderboardEntryV2[];
}

export function LeaderboardSectionCard({
  category,
  onSelectCategory,
  scope,
  onSelectScope,
  verifiedOnly,
  onToggleVerifiedOnly,
  entries,
}: LeaderboardSectionCardProps) {
  const { palette } = useTheme();
  const router = useRouter();

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.rowBetween}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Category Leaderboards</Text>
        <Trophy size={18} color={palette.accentCyan} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {LEADERBOARD_CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <Pressable
              key={cat}
              testID={`lb-cat-${cat}`}
              onPress={() => onSelectCategory(cat)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                { backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? palette.accentCyan : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {formatLeaderboardCategory(cat)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.chipRow}>
        {LEADERBOARD_SCOPES.map((sc) => {
          const active = scope === sc;
          return (
            <Pressable
              key={sc}
              testID={`lb-scope-${sc}`}
              onPress={() => onSelectScope(sc)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.chip,
                { backgroundColor: active ? palette.accentLimeSoft : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? palette.accentLimeText : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {formatLeaderboardScope(sc)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Toggle
        testID="lb-verified-toggle"
        label="Verified Only"
        subtitle="Show athletes with camera, pose, or sensor proof"
        value={verifiedOnly}
        onValueChange={onToggleVerifiedOnly}
      />

      {entries.length === 0 ? (
        <EmptyState
          title="No ranked entries yet"
          description="Opt into leaderboards in Account Centre and complete live camera verification to rank here."
          actionLabel="Open Account Centre"
          onAction={() => router.push("/account-centre")}
          accent="cyan"
        />
      ) : (
        entries.map((e) => (
          <View key={`${e.rank}-${e.display_name}`} style={styles.entryRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {formatNumber(e.rank)}. {e.display_name} · Rank {formatNumber(e.level)}
              </Text>
              <Badge
                testID={`lb-tier-${e.rank}`}
                tone={e.verification_tier && e.verification_tier !== "logged" ? "cyan" : "neutral"}
                label={formatBattleVerificationTier(e.verification_tier ?? "logged")}
                icon={<ShieldCheck size={11} color={palette.accentCyan} />}
              />
            </View>
            <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
              {formatNumber(e.score)} XP
            </Text>
          </View>
        ))
      )}
    </VitalSurface>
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
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 4,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 2 },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
});
