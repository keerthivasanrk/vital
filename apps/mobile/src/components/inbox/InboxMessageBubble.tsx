import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  AlertTriangle,
  Award,
  Dumbbell,
  Flame,
  Heart,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Trophy,
  Utensils,
} from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { useTheme } from "@/src/context/ThemeContext";
import type { InboxMessage } from "@/src/lib/api";
import { formatInboxMessageType, formatPostType } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const REACTION_OPTIONS = [
  { key: "cheer", label: "Cheer" },
  { key: "fire", label: "Fire" },
  { key: "heart", label: "Heart" },
] as const;

interface InboxMessageBubbleProps {
  readonly message: InboxMessage;
  readonly isMine: boolean;
  readonly onReact: (messageId: string, reaction: string) => void;
}

function renderSharedIcon(messageType: string, color: string) {
  switch (messageType) {
    case "shared_workout":
      return <Dumbbell size={15} color={color} />;
    case "shared_meal":
      return <Utensils size={15} color={color} />;
    case "shared_challenge":
      return <Trophy size={15} color={color} />;
    case "shared_achievement":
      return <Award size={15} color={color} />;
    default:
      return <Sparkles size={15} color={color} />;
  }
}

function renderReactionIcon(key: string, color: string) {
  if (key === "fire") return <Flame size={13} color={color} />;
  if (key === "heart") return <Heart size={13} color={color} />;
  return <ThumbsUp size={13} color={color} />;
}

export function InboxMessageBubble({ message, isMine, onReact }: InboxMessageBubbleProps) {
  const { palette } = useTheme();
  const isShared = message.message_type !== "text";
  const attachment = message.attachment ?? null;
  const attachAuthor =
    attachment && typeof attachment.author_name === "string" ? attachment.author_name : null;
  const attachPostType =
    attachment && typeof attachment.post_type === "string" ? attachment.post_type : null;

  const reactionCounts = new Map<string, number>();
  for (const r of message.reactions ?? []) {
    reactionCounts.set(r.reaction, (reactionCounts.get(r.reaction) ?? 0) + 1);
  }

  const textColor = isMine ? palette.accentLimeInk : palette.textPrimary;
  const subTextColor = isMine ? palette.accentLimeInk : palette.textSecondary;

  return (
    <View style={[styles.wrap, { alignSelf: isMine ? "flex-end" : "flex-start" }]}>
      {!isMine ? (
        <View style={styles.senderRow}>
          <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "600" }]}>
            {message.sender_name}
          </Text>
          {message.sender_is_coach ? (
            <Badge
              tone="ai"
              label="Verified Coach"
              icon={<ShieldCheck size={11} color={palette.accentAIText} />}
            />
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.bubble,
          { backgroundColor: isMine ? palette.accentLime : palette.surfaceElevated },
        ]}
      >
        {message.link_warning ? (
          <View
            testID={`link-warning-${message.id}`}
            style={[
              styles.linkWarningBox,
              { backgroundColor: palette.warningSoft, borderColor: palette.warning },
            ]}
          >
            <AlertTriangle size={14} color={palette.warningText} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[TYPE.caption, { color: palette.warningText, fontWeight: "700" }]}>
                Unverified External Link
              </Text>
              <Text style={[TYPE.caption, { color: palette.textPrimary }]}>
                Verify external URLs carefully before opening outside VITAL.
                {message.suspicious_links && message.suspicious_links.length > 0
                  ? ` (${message.suspicious_links.map((l) => l.domain).join(", ")})`
                  : ""}
              </Text>
            </View>
          </View>
        ) : null}

        {isShared ? (
          <View
            testID={`shared-card-${message.id}`}
            style={[
              styles.sharedCard,
              {
                borderColor: isMine ? "rgba(10,16,23,0.22)" : palette.borderSubtle,
                backgroundColor: isMine ? "rgba(255,255,255,0.28)" : palette.surface,
              },
            ]}
          >
            <View style={styles.sharedHeader}>
              {renderSharedIcon(
                message.message_type,
                isMine ? palette.accentLimeInk : palette.accentCyan
              )}
              <Text
                style={[
                  TYPE.caption,
                  { color: isMine ? palette.accentLimeInk : palette.accentCyan, fontWeight: "700" },
                ]}
              >
                {formatInboxMessageType(message.message_type)}
              </Text>
            </View>
            {attachAuthor ? (
              <Text style={[TYPE.caption, { color: subTextColor }]}>
                From {attachAuthor}
                {attachPostType ? ` · ${formatPostType(attachPostType)}` : ""}
              </Text>
            ) : null}
          </View>
        ) : null}

        <Text style={[TYPE.body, { color: textColor }]}>{message.content}</Text>
      </View>

      <View style={styles.reactionRow}>
        {Array.from(reactionCounts.entries()).map(([key, count]) => (
          <View
            key={key}
            testID={`msg-reaction-count-${message.id}-${key}`}
            style={[
              styles.reactionCountPill,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
            ]}
          >
            {renderReactionIcon(key, palette.accentLimeText)}
            <Text style={[TYPE.caption, styles.tabular, { color: palette.textPrimary }]}>
              {formatNumber(count)}
            </Text>
          </View>
        ))}

        {REACTION_OPTIONS.map((opt) => (
          <Pressable
            key={opt.key}
            testID={`react-msg-${message.id}-${opt.key}`}
            onPress={() => onReact(message.id, opt.key)}
            accessibilityRole="button"
            accessibilityLabel={`React with ${opt.label}`}
            style={[styles.reactBtn, { backgroundColor: palette.surface }]}
          >
            {renderReactionIcon(opt.key, palette.textSecondary)}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { maxWidth: "86%", gap: 4 },
  senderRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4 },
  bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADII.lg, gap: 8 },
  linkWarningBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: SPACING.sm,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  sharedCard: {
    padding: SPACING.sm,
    borderRadius: RADII.sm,
    borderWidth: 1,
    gap: 2,
  },
  sharedHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  reactionRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
  reactionCountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  reactBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
