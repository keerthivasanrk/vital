import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Bookmark,
  EyeOff,
  Flag,
  Flame,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react-native";
import { PulseClipMedia } from "@/src/components/pulse/PulseClipMedia";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { Badge } from "@/src/components/ui/Badge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { FeedPost } from "@/src/lib/api";
import { formatPostType, formatVisibility } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface PulsePostCardProps {
  readonly post: FeedPost;
  readonly currentUserId: string | null;
  readonly dataSaver: boolean;
  readonly mutedClips: boolean;
  readonly onToggleMute: () => void;
  readonly onPressAuthor: (userId: string) => void;
  readonly onDelete: (postId: string) => void;
  readonly onReport: (postId: string) => void;
  readonly onReact: (post: FeedPost) => void;
  readonly onOpenComments: (post: FeedPost) => void;
  readonly onShareToInbox: (post: FeedPost) => void;
  readonly onToggleSave: (postId: string) => void;
}

export function PulsePostCard({
  post,
  currentUserId,
  dataSaver,
  mutedClips,
  onToggleMute,
  onPressAuthor,
  onDelete,
  onReport,
  onReact,
  onOpenComments,
  onShareToInbox,
  onToggleSave,
}: PulsePostCardProps) {
  const { palette } = useTheme();
  const isOwner = Boolean(currentUserId && post.user_id === currentUserId);
  const isMealHiddenMacros = post.post_type === "meal" && !post.macros_visible;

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

        {isOwner ? (
          <Pressable
            testID={`delete-post-${post.id}`}
            onPress={() => onDelete(post.id)}
            accessibilityRole="button"
            accessibilityLabel="Delete post"
            style={styles.reportBtn}
          >
            <Trash2 size={16} color={palette.errorText} />
          </Pressable>
        ) : (
          <Pressable
            testID={`report-post-${post.id}`}
            onPress={() => onReport(post.id)}
            accessibilityRole="button"
            accessibilityLabel="Report post"
            style={styles.reportBtn}
          >
            <Flag size={16} color={palette.textMuted} />
          </Pressable>
        )}
      </View>

      {post.is_sample || post.is_coach || isMealHiddenMacros ? (
        <View style={styles.badgeRow}>
          {post.is_sample ? (
            <Badge
              testID={`sample-badge-${post.id}`}
              tone="cyan"
              label={post.author_username === "vital_team" ? "Sample · VITAL Team" : "Sample"}
              icon={<Sparkles size={12} color={palette.accentCyan} />}
            />
          ) : null}
          {post.is_coach ? (
            <Badge
              tone="ai"
              label="Verified Coach"
              icon={<ShieldCheck size={12} color={palette.accentAIText} />}
            />
          ) : null}
          {isMealHiddenMacros ? (
            <Badge
              testID={`macros-hidden-${post.id}`}
              tone="neutral"
              label="Macros Hidden by Default"
              icon={<EyeOff size={12} color={palette.textSecondary} />}
            />
          ) : null}
        </View>
      ) : null}

      <PulseClipMedia
        post={post}
        dataSaver={dataSaver}
        mutedClips={mutedClips}
        onToggleMute={onToggleMute}
      />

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
          testID={`react-post-${post.id}`}
          onPress={() => onReact(post)}
          accessibilityRole="button"
          accessibilityLabel={
            post.user_reaction
              ? `Remove Cheer from ${post.author_name} post`
              : `Cheer ${post.author_name} post`
          }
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
          testID={`comment-post-${post.id}`}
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
          testID={`share-post-${post.id}`}
          onPress={() => onShareToInbox(post)}
          accessibilityRole="button"
          accessibilityLabel="Share to Inbox"
          style={styles.actionBtn}
        >
          <Send size={17} color={palette.textSecondary} />
        </Pressable>
        <Pressable
          testID={`save-post-${post.id}`}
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
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  reportBtn: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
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
