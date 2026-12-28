import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Camera, Eye, Flag, Sparkles } from "lucide-react-native";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { Badge } from "@/src/components/ui/Badge";
import { Chip } from "@/src/components/ui/Chip";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { MediaTile } from "@/src/components/ui/MediaTile";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import { type StoryItemV2, type StoryViewerItem, vitalClient } from "@/src/lib/api";
import { formatVisibility, type PostVisibility } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export const STORY_STICKERS = ["Momentum", "Rhythm", "PR", "Level"] as const;

interface StoryCreatorSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly sheetError: string | null;
  readonly busy: boolean;
  readonly onPublish: (payload: {
    readonly title: string;
    readonly visibility: PostVisibility;
    readonly stickers: readonly string[];
    readonly mediaKey?: string | null;
  }) => void;
}

export function StoryCreatorSheet({
  visible,
  onClose,
  sheetError,
  busy,
  onPublish,
}: StoryCreatorSheetProps) {
  const { palette } = useTheme();
  const [title, setTitle] = useState("");
  const [stickers, setStickers] = useState<string[]>(["Rhythm"]);
  const [visibility, setVisibility] = useState<PostVisibility>("friends");
  const [mediaKey, setMediaKey] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);

  function toggleSticker(label: string): void {
    setStickers((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  }

  async function handleAttachStorySnapshot(): Promise<void> {
    if (attaching) return;
    setAttaching(true);
    try {
      const desc = await vitalClient.createMediaUploadUrl({
        filename: "story-snap.jpg",
        content_type: "image/jpeg",
        media_type: "image",
      });
      const up = await vitalClient.uploadSocialMedia({
        storage_key: desc.storage_key,
        upload_token: desc.upload_token,
        content_base64: "VklUQUxTVE9SWVNOQVA=",
      });
      setMediaKey(up.storage_key);
    } catch {
      // Allow text + sticker stories even without media upload
    } finally {
      setAttaching(false);
    }
  }

  return (
    <VitalBottomSheet visible={visible} onClose={onClose} title="Create Pulse Story">
      {sheetError ? <ErrorBanner message={sheetError} /> : null}
      <VitalInput
        label="Story Headline"
        placeholder="Showing up for 15 minutes today..."
        value={title}
        onChangeText={setTitle}
      />

      <View style={styles.section}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Add Stickers</Text>
        <View style={styles.chipRow}>
          {STORY_STICKERS.map((st) => (
            <Chip
              key={st}
              testID={`story-sticker-${st}`}
              label={st}
              selected={stickers.includes(st)}
              icon={<Sparkles size={14} color={palette.accentLimeText} />}
              onPress={() => toggleSticker(st)}
            />
          ))}
        </View>
      </View>

      <View style={styles.mediaRow}>
        <VitalButton
          testID="story-attach-snapshot-btn"
          label={mediaKey ? "Snapshot Attached" : "Attach Camera Snapshot"}
          variant="secondary"
          compact
          loading={attaching}
          icon={<Camera size={16} color={palette.textPrimary} />}
          onPress={() => void handleAttachStorySnapshot()}
        />
      </View>

      <View style={styles.chipRow}>
        {(["friends", "public", "private"] as const).map((v) => {
          const active = visibility === v;
          return (
            <Pressable
              key={v}
              onPress={() => setVisibility(v)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.visChip,
                { backgroundColor: active ? palette.accentCyanSoft : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? palette.accentCyan : palette.textPrimary, fontWeight: "600" },
                ]}
              >
                {formatVisibility(v)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <VitalButton
        testID="story-publish-btn"
        label="Share 24h Story"
        loading={busy}
        disabled={!title.trim()}
        onPress={() => {
          onPublish({ title, visibility, stickers, mediaKey });
          setTitle("");
          setMediaKey(null);
        }}
      />
    </VitalBottomSheet>
  );
}

interface StoryViewerSheetProps {
  readonly story: StoryItemV2 | null;
  readonly currentUserId: string | null;
  readonly viewCount: number;
  readonly viewers: readonly StoryViewerItem[];
  readonly onClose: () => void;
  readonly onReport: (storyId: string) => void;
}

export function StoryViewerSheet({
  story,
  currentUserId,
  viewCount,
  viewers,
  onClose,
  onReport,
}: StoryViewerSheetProps) {
  const { palette } = useTheme();
  const isOwn = Boolean(story && currentUserId && story.user_id === currentUserId);
  const stickers = story?.card_payload?.stickers ?? [];
  const mediaUrl = typeof story?.card_payload?.media_url === "string" ? story.card_payload.media_url : null;

  return (
    <VitalBottomSheet
      visible={Boolean(story)}
      onClose={onClose}
      title={story?.author_name}
      subtitle="24-hour Pulse Story"
    >
      {story?.card_payload?.is_sample ? <Badge tone="cyan" label="VITAL Team · Sample" /> : null}
      {mediaUrl ? <MediaTile uri={mediaUrl} title={story?.title} /> : null}
      <AchievementCard title="STORY" metric={story?.title ?? ""} accent="ai" />

      {stickers.length > 0 ? (
        <View style={styles.chipRow}>
          {stickers.map((st) => (
            <Badge key={st} tone="lime" label={st} />
          ))}
        </View>
      ) : null}

      <View style={styles.viewerMeta}>
        <View style={styles.viewCountRow}>
          <Eye size={16} color={palette.textSecondary} />
          <Text testID="story-view-count" style={[TYPE.callout, { color: palette.textPrimary }]}>
            {formatNumber(viewCount)} view(s)
          </Text>
        </View>
        {story && !isOwn ? (
          <Pressable
            onPress={() => onReport(story.id)}
            accessibilityRole="button"
            accessibilityLabel="Report story"
            style={styles.reportBtn}
          >
            <Flag size={16} color={palette.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {isOwn && viewers.length > 0 ? (
        <View style={styles.viewerList}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Viewers</Text>
          {viewers.map((v) => (
            <Text key={v.viewer_user_id} style={[TYPE.secondary, { color: palette.textPrimary }]}>
              • {v.display_name}
            </Text>
          ))}
        </View>
      ) : null}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.xs },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  mediaRow: { flexDirection: "row", alignItems: "center" },
  visChip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  viewerMeta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  viewCountRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  reportBtn: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  viewerList: { gap: 4, paddingTop: SPACING.xs },
});
