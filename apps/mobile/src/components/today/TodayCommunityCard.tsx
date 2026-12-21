import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import type { TodayChallengeSummary } from "@/src/components/today/useTodayState";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { FeedPost } from "@/src/lib/api";
import { formatLeaderboardCategory, formatPostType } from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface TodayCommunityCardProps {
  readonly challenges: readonly TodayChallengeSummary[];
  readonly feedMoves: readonly FeedPost[];
  readonly onOpenBattles: () => void;
  readonly onOpenPulse: () => void;
  readonly onCheerPost: (postId: string) => void;
}

export function TodayCommunityCard({
  challenges,
  feedMoves,
  onOpenBattles,
  onOpenPulse,
  onCheerPost,
}: TodayCommunityCardProps) {
  const { palette } = useTheme();

  return (
    <>
      <View style={{ gap: SPACING.md }}>
        <Pressable
          onPress={onOpenBattles}
          accessibilityRole="button"
          accessibilityLabel="See all health challenges"
          style={styles.sectionHeader}
        >
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Health Challenges</Text>
          <Text style={[TYPE.secondary, { color: palette.accentLimeText, fontWeight: "600" }]}>
            See all
          </Text>
        </Pressable>
        {challenges.length === 0 ? (
          <EmptyState
            title="No active challenges yet"
            description="Join or create an opt-in 7-day consistency or movement battle when you are ready."
            actionLabel="Browse Battles"
            onAction={onOpenBattles}
            accent="cyan"
          />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {challenges.map((ch) => (
              <Pressable key={ch.id} onPress={onOpenBattles} style={{ width: 240 }}>
                <AchievementCard
                  title={formatLeaderboardCategory(ch.category)}
                  metric={ch.title}
                  subtitle={`${ch.participants.length} participant(s) · Category-fair`}
                  accent="cyan"
                />
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      <View style={{ gap: SPACING.md }}>
        <Pressable onPress={onOpenPulse} style={styles.sectionHeader} accessibilityRole="button">
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Your Chasers Are Making Moves</Text>
          <ChevronRight size={18} color={palette.textSecondary} />
        </Pressable>
        {feedMoves.length === 0 ? (
          <EmptyState
            title="No Chaser updates yet"
            description="Follow friends in Pulse to celebrate their milestones and personal records here."
            actionLabel="Explore Pulse"
            onAction={onOpenPulse}
          />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {feedMoves.map((post) => (
              <VitalSurface key={post.id} style={{ width: 260, gap: 8 }}>
                <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
                  {post.author_name} · {formatPostType(post.post_type)}
                </Text>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]} numberOfLines={2}>
                  {post.achievement_card?.metric || post.caption}
                </Text>
                <Pressable
                  onPress={() => onCheerPost(post.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Cheer ${post.author_name}`}
                  style={[styles.miniBtn, { backgroundColor: palette.surfaceElevated, alignSelf: "flex-start" }]}
                >
                  <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "600" }]}>
                    Cheer · {post.reactions_count}
                  </Text>
                </Pressable>
              </VitalSurface>
            ))}
          </ScrollView>
        )}
      </View>

      <VitalSurface>
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>
          Non-diagnostic wellness guidance for adults (18+). VITAL does not provide medical advice,
          diagnosis, or treatment; consult a healthcare professional for clinical conditions or
          dietary restrictions.
        </Text>
      </VitalSurface>
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  miniBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
