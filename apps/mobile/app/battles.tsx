import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Swords, Trophy } from "lucide-react-native";
import { BattlesCommunitySections } from "@/src/components/battles/BattlesCommunitySections";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { formatLeaderboardCategory, type LeaderboardCategory } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const LEADERBOARD_CATEGORIES: readonly LeaderboardCategory[] = [
  "consistency",
  "walking",
  "calisthenics",
  "nutrition",
];

export default function BattlesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const [title, setTitle] = useState("");
  const [lbCategory, setLbCategory] = useState<LeaderboardCategory>("consistency");
  const [challenges, setChallenges] = useState<
    {
      id: string;
      title: string;
      category: string;
      participants: { user_id: string; score: number }[];
    }[]
  >([]);
  const [leaderboard, setLeaderboard] = useState<
    { rank: number; display_name: string; level: number; score: number }[]
  >([]);
  const [achievements, setAchievements] = useState<
    { id: string; name: string; description: string; xp_bonus: number; unlocked: boolean }[]
  >([]);
  const [communities, setCommunities] = useState<
    { id: string; name: string; category: string; description: string }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [ch, lb, ach, comm] = await Promise.all([
        vitalClient.getChallenges(),
        vitalClient.getLeaderboard(lbCategory),
        vitalClient.getAchievements(),
        vitalClient.getCommunities(),
      ]);
      setChallenges(ch);
      setLeaderboard(lb.entries);
      setAchievements(ach);
      setCommunities(comm);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Battles & Trophies.");
    }
  }, [lbCategory]);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  async function handleCreateChallenge(): Promise<void> {
    if (!title.trim() || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.createChallenge(title.trim());
      setTitle("");
      setStatusMsg("7-day Friend Battle created.");
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create battle.");
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinChallenge(id: string): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.joinChallenge(id);
      setStatusMsg("Joined battle.");
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not join battle.");
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinCommunity(id: string, name: string): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.joinCommunity(id);
      setStatusMsg(`Joined ${name}.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not join community.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: Math.max(insets.bottom + 24, 40) },
      ]}
    >
      {errorMsg ? <ErrorBanner message={errorMsg} onRetry={loadAll} /> : null}
      {statusMsg ? <Text style={[TYPE.secondary, { color: palette.success }]}>{statusMsg}</Text> : null}

      <VitalSurface elevated style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>7-Day Friend Battles</Text>
          <Swords size={18} color={palette.accentLimeText} />
        </View>
        <View style={styles.createRow}>
          <View style={{ flex: 1 }}>
            <VitalInput placeholder="New battle title..." value={title} onChangeText={setTitle} />
          </View>
          <VitalButton
            label="Create"
            compact
            loading={busy}
            onPress={() => void handleCreateChallenge()}
          />
        </View>
        {challenges.length === 0 ? (
          <EmptyState
            title="No active battles yet"
            description="Create a 7-day consistency battle above and invite chasers from Pulse."
          />
        ) : (
          challenges.map((c) => (
            <View key={c.id} style={[styles.rowBetween, { paddingVertical: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{c.title}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {formatNumber(c.participants.length)} participant(s) ·{" "}
                  {formatLeaderboardCategory(c.category)}
                </Text>
              </View>
              <VitalButton
                label="Join"
                variant="secondary"
                compact
                disabled={busy}
                onPress={() => void handleJoinChallenge(c.id)}
              />
            </View>
          ))
        )}
      </VitalSurface>

      <VitalSurface style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Category Leaderboards</Text>
          <Trophy size={18} color={palette.accentCyan} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {LEADERBOARD_CATEGORIES.map((cat) => {
            const active = lbCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setLbCategory(cat)}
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
        {leaderboard.length === 0 ? (
          <EmptyState
            title="No ranked entries yet"
            description="Opt into leaderboards in Account Centre and complete live camera verification to rank here."
            actionLabel="Open Account Centre"
            onAction={() => router.push("/account-centre")}
            accent="cyan"
          />
        ) : (
          leaderboard.map((e) => (
            <View key={`${e.rank}-${e.display_name}`} style={styles.rowBetween}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {formatNumber(e.rank)}. {e.display_name} · Rank {formatNumber(e.level)}
              </Text>
              <Text style={[TYPE.bodyStrong, styles.tabular, { color: palette.accentLimeText }]}>
                {formatNumber(e.score)} XP
              </Text>
            </View>
          ))
        )}
      </VitalSurface>

      <BattlesCommunitySections
        achievements={achievements}
        communities={communities}
        busy={busy}
        onJoinCommunity={(id, name) => void handleJoinCommunity(id, name)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  createRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  chipRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
