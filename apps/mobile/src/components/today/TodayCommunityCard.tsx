import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Award, ChevronRight, Sparkles } from "lucide-react-native";
import type { TodayChallengeSummary } from "@/src/components/today/useTodayState";
import { Avatar } from "@/src/components/ui/Avatar";
import { Badge } from "@/src/components/ui/Badge";
import { Card } from "@/src/components/ui/Card";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { useOptionalToast } from "@/src/components/ui/Toast";
import { useTheme } from "@/src/context/ThemeContext";
import type { FeedPost } from "@/src/lib/api";
import { formatLeaderboardCategory, formatPostType } from "@/src/lib/copy";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface TodayFeedMove extends FeedPost {
  readonly author_rhythm_days?: number;
}

export interface TodayCommunityCardProps {
  readonly challenges: readonly TodayChallengeSummary[];
  readonly feedMoves: readonly TodayFeedMove[];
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
  const toast = useOptionalToast();
  const hasAny = challenges.length > 0 || feedMoves.length > 0;

  function handleCheer(post: TodayFeedMove): void {
    triggerHaptic("light");
    toast?.showToast({ tone: "success", message: `Cheered ${post.author_name}` });
    onCheerPost(post.id);
  }

  return (
    <View style={styles.root}>
      <View style={styles.sectionHeader}>
        <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Challenges &amp; Chasers</Text>
        <View style={styles.headerLinks}>
          <Pressable
            onPress={onOpenBattles}
            accessibilityRole="button"
            accessibilityLabel="See all health challenges"
            style={styles.headerLinkBtn}
          >
            <Text style={[TYPE.secondary, { color: palette.accentLimeText, fontWeight: "600" }]}>
              See all
            </Text>
          </Pressable>
          <Pressable
            onPress={onOpenPulse}
            accessibilityRole="button"
            accessibilityLabel="Open Pulse community"
            style={styles.headerLinkBtn}
          >
            <Text style={[TYPE.secondary, { color: palette.textSecondary, fontWeight: "600" }]}>
              Pulse
            </Text>
            <ChevronRight size={16} color={palette.textSecondary} />
          </Pressable>
        </View>
      </View>

      {!hasAny ? (
        <EmptyState
          testID="today-community-empty"
          illustration="community"
          accent="cyan"
          title="Your pace comes first"
          description="Enjoying a quiet solo session today is always welcome. Whenever you are ready, join a category-fair challenge or follow Chasers in Pulse."
          actionLabel="Explore Pulse"
          onAction={onOpenPulse}
        />
      ) : (
        <ScrollView
          testID="today-community-scroll"
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalRow}
        >
          {challenges.map((ch) => (
            <Card
              key={`challenge-${ch.id}`}
              testID={`today-challenge-${ch.id}`}
              variant="compact"
              domain="flow"
              onPress={onOpenBattles}
              accessibilityLabel={`${ch.title}, ${formatLeaderboardCategory(ch.category)} challenge`}
              style={styles.horizontalCard}
            >
              <View style={styles.cardInner}>
                <View style={styles.cardTopMeta}>
                  <Badge
                    tone="cyan"
                    icon={<Award size={12} color={palette.accentCyan} />}
                    label={formatLeaderboardCategory(ch.category)}
                  />
                </View>
                <Text style={[TYPE.h3, { color: palette.textPrimary }]} numberOfLines={2}>
                  {ch.title}
                </Text>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                  {ch.participants.length} participant(s) · Opt-in battle
                </Text>
              </View>
            </Card>
          ))}

          {feedMoves.map((post) => (
            <Card
              key={`move-${post.id}`}
              testID={`today-chaser-${post.id}`}
              variant="compact"
              style={styles.horizontalCard}
            >
              <View style={styles.cardInner}>
                <View style={styles.chaserHeader}>
                  <Avatar
                    name={post.author_name}
                    size={36}
                    rhythmDays={post.author_rhythm_days}
                    rhythmProgress={post.author_rhythm_days === undefined ? 1 : undefined}
                  />
                  <View style={styles.chaserMeta}>
                    <Text
                      style={[TYPE.bodyStrong, { color: palette.textPrimary }]}
                      numberOfLines={1}
                    >
                      {post.author_name}
                    </Text>
                    <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                      {formatPostType(post.post_type)}
                    </Text>
                  </View>
                </View>
                <Text style={[TYPE.secondary, { color: palette.textPrimary }]} numberOfLines={2}>
                  {post.achievement_card?.metric || post.caption}
                </Text>
                <Pressable
                  onPress={() => handleCheer(post)}
                  accessibilityRole="button"
                  accessibilityLabel={`Cheer ${post.author_name}`}
                  style={({ pressed }) => [
                    styles.cheerBtn,
                    {
                      backgroundColor: palette.accentLimeSoft,
                      borderColor: palette.accentLimeText,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Sparkles size={14} color={palette.accentLimeText} />
                  <Text
                    style={[
                      TYPE.caption,
                      TABULAR_NUMS,
                      { color: palette.accentLimeText, fontWeight: "700" },
                    ]}
                  >
                    Cheer · {post.reactions_count}
                  </Text>
                </Pressable>
              </View>
            </Card>
          ))}
        </ScrollView>
      )}

      <Card variant="compact">
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>
          Non-diagnostic wellness guidance for adults (18+). VITAL does not provide medical advice,
          diagnosis, or treatment; consult a healthcare professional for clinical conditions or
          dietary restrictions.
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: SPACING.md },
  sectionHeader: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerLinks: { flexDirection: "row", alignItems: "center", gap: SPACING.xs },
  headerLinkBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  horizontalRow: { gap: SPACING.md, paddingVertical: 2 },
  horizontalCard: { width: 248 },
  cardInner: { gap: SPACING.sm },
  cardTopMeta: { flexDirection: "row", alignItems: "center" },
  chaserHeader: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  chaserMeta: { flex: 1, gap: 1 },
  cheerBtn: {
    alignSelf: "flex-start",
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
});
