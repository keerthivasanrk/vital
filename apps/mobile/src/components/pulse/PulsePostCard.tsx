import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Bookmark,
  Flag,
  Flame,
  MessageSquare,
  Send,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react-native";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { FeedPost } from "@/src/lib/api";
import { formatExerciseCategory, formatPostType, formatVisibility } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface PulsePostCardProps {
  readonly post: FeedPost;
  readonly mutedClips: boolean;
  readonly onToggleMute: () => void;
  readonly onPressAuthor: (userId: string) => void;
  readonly onReport: (postId: string) => void;
  readonly onReact: (postId: string) => void;
  readonly onOpenComments: (post: FeedPost) => void;
  readonly onShareToInbox: () => void;
  readonly onToggleSave: (postId: string) => void;
}

export function PulsePostCard({
  post,
  mutedClips,
  onToggleMute,
  onPressAuthor,
  onReport,
  onReact,
  onOpenComments,
  onShareToInbox,
  onToggleSave,
}: PulsePostCardProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.postHeader}>
        <Pressable
          onPress={() => onPressAuthor(post.user_id)}
          accessibilityRole="button"
          accessibilityLabel={`Open profile for ${post.author_name}`}
          style={styles.authorRow}
        >
          <View style={[styles.smallAvatar, { backgroundColor: palette.surfaceElevated }]}>
            <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
              {post.author_name.slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{post.author_name}</Text>
            <Text style={[TYPE.caption, { color: palette.textMuted }]}>
              {post.author_username ? `@${post.author_username} · ` : ""}
              {formatPostType(post.post_type)} · {formatVisibility(post.visibility)}
            </Text>
          </View>
        </Pressable>
        <Pressable
          onPress={() => onReport(post.id)}
          accessibilityRole="button"
          accessibilityLabel="Report post"
          style={styles.reportBtn}
        >
          <Flag size={16} color={palette.textMuted} />
        </Pressable>
      </View>

      {post.post_type === "clip" ? (
        <View style={[styles.clipBox, { backgroundColor: palette.surfaceElevated }]}>
          <Video size={32} color={palette.accentAI} />
          <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
            {post.clip_metadata?.title || post.caption}
          </Text>
          <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
            {formatNumber(post.clip_metadata?.duration_sec ?? 15)}s Clip ·{" "}
            {formatExerciseCategory(post.clip_metadata?.category ?? "training")}
          </Text>
          <Pressable
            onPress={onToggleMute}
            accessibilityRole="button"
            accessibilityLabel={mutedClips ? "Unmute clip" : "Mute clip"}
            style={[styles.muteBtn, { backgroundColor: palette.surface }]}
          >
            {mutedClips ? (
              <VolumeX size={16} color={palette.textSecondary} />
            ) : (
              <Volume2 size={16} color={palette.accentLimeText} />
            )}
          </Pressable>
        </View>
      ) : null}

      {post.achievement_card ? (
        <AchievementCard
          title={post.achievement_card.title || "VITAL Flex"}
          metric={post.achievement_card.metric || "Milestone"}
          accent="lime"
        />
      ) : null}

      <Text style={[TYPE.body, { color: palette.textPrimary }]}>{post.caption}</Text>

      <View style={styles.actionsBar}>
        <Pressable
          onPress={() => onReact(post.id)}
          accessibilityRole="button"
          accessibilityLabel={`React to ${post.author_name} post`}
          style={styles.actionBtn}
        >
          <Flame
            size={18}
            color={post.user_reaction ? palette.accentLimeText : palette.textSecondary}
          />
          <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
            {formatNumber(post.reactions_count)}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onOpenComments(post)}
          accessibilityRole="button"
          accessibilityLabel={`Comments on ${post.author_name} post`}
          style={styles.actionBtn}
        >
          <MessageSquare size={18} color={palette.textSecondary} />
          <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
            {formatNumber(post.comments_count)}
          </Text>
        </Pressable>
        <Pressable
          onPress={onShareToInbox}
          accessibilityRole="button"
          accessibilityLabel="Share to inbox"
          style={styles.actionBtn}
        >
          <Send size={17} color={palette.textSecondary} />
        </Pressable>
        <Pressable
          onPress={() => onToggleSave(post.id)}
          accessibilityRole="button"
          accessibilityLabel={post.is_saved ? "Unsave post" : "Save post"}
          style={[styles.actionBtn, { marginLeft: "auto" }]}
        >
          <Bookmark
            size={18}
            color={post.is_saved ? palette.accentLimeText : palette.textSecondary}
          />
        </Pressable>
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  postHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  smallAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  reportBtn: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  clipBox: {
    minHeight: 200,
    borderRadius: RADII.lg,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 10,
  },
  muteBtn: {
    position: "absolute",
    bottom: 12,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  actionsBar: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 4 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minWidth: 44,
    minHeight: 44,
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
