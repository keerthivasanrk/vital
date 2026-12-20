import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Award, Swords, Trophy, Users } from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function BattlesScreen() {
  const { palette } = useTheme();
  const [title, setTitle] = useState("");
  const [lbCategory, setLbCategory] = useState("consistency");
  const [challenges, setChallenges] = useState<
    Array<{ id: string; title: string; category: string; participants: Array<{ user_id: string; score: number }> }>
  >([]);
  const [leaderboard, setLeaderboard] = useState<
    Array<{ rank: number; display_name: string; level: number; score: number }>
  >([]);
  const [achievements, setAchievements] = useState<
    Array<{ id: string; name: string; description: string; xp_bonus: number; unlocked: boolean }>
  >([]);
  const [communities, setCommunities] = useState<
    Array<{ id: string; name: string; category: string; description: string }>
  >([]);

  const loadAll = useCallback(async () => {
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
  }, [lbCategory]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.background }} contentContainerStyle={styles.scroll}>
      {/* Active Friend Battles */}
      <VitalSurface elevated style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>7-Day Friend Battles</Text>
          <Swords size={18} color={palette.accentLime} />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <VitalInput placeholder="New battle title..." value={title} onChangeText={setTitle} />
          </View>
          <VitalButton
            label="Create"
            compact
            onPress={async () => {
              if (!title.trim()) return;
              await vitalClient.createChallenge(title.trim());
              setTitle("");
              await loadAll();
            }}
          />
        </View>
        {challenges.map((c) => (
          <View key={c.id} style={[styles.rowBetween, { paddingVertical: 8 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{c.title}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {c.participants.length} participant(s) · {c.category}
              </Text>
            </View>
            <VitalButton
              label="Join"
              variant="secondary"
              compact
              onPress={async () => {
                await vitalClient.joinChallenge(c.id);
                await loadAll();
              }}
            />
          </View>
        ))}
      </VitalSurface>

      {/* Category-Fair Leaderboards */}
      <VitalSurface style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Category Leaderboards</Text>
          <Trophy size={18} color={palette.accentCyan} />
        </View>
        <View style={styles.chipRow}>
          {["consistency", "walking", "calisthenics", "nutrition"].map((cat) => (
            <Pressable
              key={cat}
              onPress={() => setLbCategory(cat)}
              style={[
                styles.chip,
                { backgroundColor: lbCategory === cat ? palette.accentCyanSoft : palette.surfaceElevated },
              ]}
            >
              <Text style={[TYPE.caption, { color: lbCategory === cat ? palette.accentCyan : palette.textPrimary }]}>
                {cat}
              </Text>
            </Pressable>
          ))}
        </View>
        {leaderboard.map((e) => (
          <View key={`${e.rank}-${e.display_name}`} style={styles.rowBetween}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {e.rank}. {e.display_name} · Rank {e.level}
            </Text>
            <Text style={[TYPE.bodyStrong, { color: palette.accentLime }]}>{e.score} XP</Text>
          </View>
        ))}
      </VitalSurface>

      {/* Trophies */}
      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>VITAL Trophies</Text>
          <Award size={18} color={palette.accentAI} />
        </View>
        {achievements.map((a) => (
          <View key={a.id} style={[styles.rowBetween, { paddingVertical: 6 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: a.unlocked ? palette.accentLime : palette.textPrimary }]}>
                {a.name} {a.unlocked ? "· UNLOCKED" : ""}
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{a.description}</Text>
            </View>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>+{a.xp_bonus} XP</Text>
          </View>
        ))}
      </VitalSurface>

      {/* Communities */}
      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Communities</Text>
          <Users size={18} color={palette.accentLime} />
        </View>
        {communities.map((comm) => (
          <View key={comm.id} style={[styles.rowBetween, { paddingVertical: 6 }]}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{comm.name}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{comm.description}</Text>
            </View>
            <VitalButton
              label="Join"
              variant="secondary"
              compact
              onPress={() => vitalClient.joinCommunity(comm.id)}
            />
          </View>
        ))}
      </VitalSurface>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg, paddingBottom: 36 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADII.pill },
});
