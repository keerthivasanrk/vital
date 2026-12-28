import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BlurView } from "expo-blur";
import { Captions, Eye, EyeOff, Play, Video, Volume2, VolumeX } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { MediaTile } from "@/src/components/ui/MediaTile";
import { useTheme } from "@/src/context/ThemeContext";
import type { FeedPost, PostMediaItem } from "@/src/lib/api";
import { formatExerciseCategory } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface PulseClipMediaProps {
  readonly post: FeedPost;
  readonly dataSaver: boolean;
  readonly mutedClips: boolean;
  readonly onToggleMute: () => void;
}

export function PulseClipMedia({
  post,
  dataSaver,
  mutedClips,
  onToggleMute,
}: PulseClipMediaProps) {
  const { palette } = useTheme();
  const [unblurred, setUnblurred] = useState(false);
  const [clipLoaded, setClipLoaded] = useState(false);

  const mediaList: readonly PostMediaItem[] = post.media ?? [];
  const primaryMedia = mediaList[0];
  const isClip = post.post_type === "clip" || primaryMedia?.media_type === "video";
  const hasMediaOrClip = isClip || mediaList.length > 0;
  const shouldShowBlurVeil = Boolean(post.blur_preview) && !unblurred;

  if (!hasMediaOrClip && !post.blur_preview) {
    return null;
  }

  if (shouldShowBlurVeil) {
    return (
      <View
        testID={`blur-veil-${post.id}`}
        style={[
          styles.blurBox,
          { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
        ]}
      >
        <BlurView intensity={24} tint={palette.mode} style={StyleSheet.absoluteFill} />
        <EyeOff size={24} color={palette.textSecondary} />
        <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, textAlign: "center" }]}>
          Private Progress Preview
        </Text>
        <Text style={[TYPE.caption, { color: palette.textSecondary, textAlign: "center" }]}>
          Blurred by default for privacy.
        </Text>
        <Pressable
          testID={`unblur-btn-${post.id}`}
          onPress={() => setUnblurred(true)}
          accessibilityRole="button"
          accessibilityLabel="Tap to Unblur"
          style={[styles.unblurBtn, { backgroundColor: palette.accentLime }]}
        >
          <Eye size={16} color={palette.accentLimeInk} />
          <Text style={[TYPE.caption, { color: palette.accentLimeInk, fontWeight: "700" }]}>
            Tap to Unblur
          </Text>
        </Pressable>
      </View>
    );
  }

  const clipTitle = post.clip_metadata?.title || post.caption;
  const durationSec = primaryMedia?.duration_seconds ?? post.clip_metadata?.duration_sec ?? 15;
  const hasCaptions = Boolean(primaryMedia?.caption_vtt_url);
  const clipCategory = formatExerciseCategory(post.clip_metadata?.category ?? "training");

  return (
    <View style={styles.mediaWrap}>
      {post.blur_preview ? (
        <Pressable
          testID={`reblur-btn-${post.id}`}
          onPress={() => setUnblurred(false)}
          accessibilityRole="button"
          accessibilityLabel="Hide Again"
          style={[styles.reblurChip, { backgroundColor: palette.surfaceElevated }]}
        >
          <EyeOff size={14} color={palette.textSecondary} />
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Hide Again</Text>
        </Pressable>
      ) : null}

      {isClip ? (
        dataSaver && !clipLoaded ? (
          <View
            testID={`clip-datasaver-${post.id}`}
            style={[
              styles.clipBox,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
            ]}
          >
            <Badge tone="cyan" label="Save Data Mode" />
            <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
              {clipTitle}
            </Text>
            <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
              {formatNumber(Math.round(durationSec))}s Clip · {clipCategory}
            </Text>
            {hasCaptions ? (
              <View style={styles.vttRow}>
                <Captions size={14} color={palette.accentLimeText} />
                <Text style={[TYPE.caption, { color: palette.accentLimeText }]}>
                  Captions (VTT) Ready
                </Text>
              </View>
            ) : null}
            <Pressable
              testID={`load-clip-btn-${post.id}`}
              onPress={() => setClipLoaded(true)}
              accessibilityRole="button"
              accessibilityLabel={`Load Clip: ${clipTitle}`}
              style={[styles.playPill, { backgroundColor: palette.accentAI }]}
            >
              <Play size={16} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />
              <Text
                style={[
                  TYPE.caption,
                  { color: palette.mode === "dark" ? "#0A1017" : "#FFFFFF", fontWeight: "700" },
                ]}
              >
                Load Clip
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={[styles.clipBox, { backgroundColor: palette.surfaceElevated }]}>
            {primaryMedia?.thumbnail_url || primaryMedia?.url ? (
              <MediaTile
                uri={primaryMedia.thumbnail_url ?? primaryMedia.url}
                title={clipTitle}
                subtitle={`${formatNumber(Math.round(durationSec))}s Clip · ${clipCategory}`}
                badge={hasCaptions ? "VTT Captions" : "Clip"}
                style={{ width: "100%" }}
              />
            ) : (
              <>
                <Video size={30} color={palette.accentAI} />
                <Text style={[TYPE.h3, { color: palette.textPrimary, textAlign: "center" }]}>
                  {clipTitle}
                </Text>
                <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
                  {formatNumber(Math.round(durationSec))}s Clip · {clipCategory}
                </Text>
              </>
            )}
            {hasCaptions ? (
              <View style={styles.vttRow}>
                <Captions size={14} color={palette.accentLimeText} />
                <Text style={[TYPE.caption, { color: palette.accentLimeText }]}>
                  Captions (VTT) Ready
                </Text>
              </View>
            ) : null}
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
        )
      ) : primaryMedia?.url ? (
        <MediaTile
          testID={`post-image-${post.id}`}
          uri={primaryMedia.url}
          placeholderLabel="Snapshot preview"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mediaWrap: { gap: SPACING.sm },
  blurBox: {
    minHeight: 170,
    borderRadius: RADII.lg,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
    gap: SPACING.sm,
  },
  unblurBtn: {
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  reblurChip: {
    alignSelf: "flex-end",
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  clipBox: {
    minHeight: 190,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.lg,
    gap: SPACING.sm,
    position: "relative",
  },
  playPill: {
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  vttRow: { flexDirection: "row", alignItems: "center", gap: 6 },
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
  tabular: { fontVariant: ["tabular-nums"] },
});
