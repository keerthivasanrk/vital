import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AchievementCard } from "@/src/components/ui/AchievementCard";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { FeedPost } from "@/src/lib/api";
import { formatPostType, formatVisibility, type PostVisibility } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface DiscoverAthlete {
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
  readonly level: number;
  readonly rank_title: string;
  readonly is_chasing: boolean;
}

export interface PostCommentItem {
  readonly id: string;
  readonly author_name: string;
  readonly content: string;
}

interface PulseSheetsProps {
  readonly sheetError: string | null;
  readonly showComposer: boolean;
  readonly onCloseComposer: () => void;
  readonly postType: "flex" | "clip" | "milestone";
  readonly onSelectPostType: (value: "flex" | "clip" | "milestone") => void;
  readonly cardMetric: string;
  readonly onChangeCardMetric: (val: string) => void;
  readonly caption: string;
  readonly onChangeCaption: (val: string) => void;
  readonly visibility: PostVisibility;
  readonly onSelectVisibility: (val: PostVisibility) => void;
  readonly publishing: boolean;
  readonly onPublish: () => void;
  readonly showDiscover: boolean;
  readonly onCloseDiscover: () => void;
  readonly discoverQ: string;
  readonly onChangeDiscoverQ: (val: string) => void;
  readonly onSearchPeople: (qOverride?: string) => void;
  readonly athletes: readonly DiscoverAthlete[];
  readonly onPressAthlete: (userId: string) => void;
  readonly onToggleFollow: (athlete: DiscoverAthlete) => void;
  readonly commentPost: FeedPost | null;
  readonly onCloseComments: () => void;
  readonly comments: readonly PostCommentItem[];
  readonly newComment: string;
  readonly onChangeNewComment: (val: string) => void;
  readonly onSendComment: () => void;
  readonly activeStory: { readonly author_name: string; readonly title: string } | null;
  readonly onCloseStory: () => void;
}

export function PulseSheets(props: PulseSheetsProps) {
  const { palette } = useTheme();

  return (
    <>
      <VitalBottomSheet
        visible={props.showComposer}
        onClose={props.onCloseComposer}
        title="Share on Pulse"
      >
        {props.sheetError ? <ErrorBanner message={props.sheetError} /> : null}
        <View style={styles.chipRow}>
          {(["flex", "milestone", "clip"] as const).map((pt) => {
            const active = props.postType === pt;
            return (
              <Pressable
                key={pt}
                onPress={() => props.onSelectPostType(pt)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.chip,
                  { backgroundColor: active ? palette.accentLime : palette.surfaceElevated },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    { color: active ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
                  ]}
                >
                  {formatPostType(pt)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {props.postType !== "clip" ? (
          <VitalInput
            label="Flex Card Headline"
            value={props.cardMetric}
            onChangeText={props.onChangeCardMetric}
          />
        ) : null}
        <VitalInput
          label="Caption"
          placeholder="Share your workout, nutrition win, or progress..."
          value={props.caption}
          onChangeText={props.onChangeCaption}
          multiline
        />
        <View style={styles.chipRow}>
          {(["friends", "public", "private"] as const).map((v) => {
            const active = props.visibility === v;
            return (
              <Pressable
                key={v}
                onPress={() => props.onSelectVisibility(v)}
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
                    { color: active ? palette.accentCyan : palette.textPrimary, fontWeight: "600" },
                  ]}
                >
                  Visibility: {formatVisibility(v)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <VitalButton label="Publish" loading={props.publishing} onPress={props.onPublish} />
      </VitalBottomSheet>

      <VitalBottomSheet
        visible={props.showDiscover}
        onClose={props.onCloseDiscover}
        title="Discover Athletes"
      >
        {props.sheetError ? <ErrorBanner message={props.sheetError} /> : null}
        <View style={styles.searchRow}>
          <View style={{ flex: 1 }}>
            <VitalInput
              placeholder="Search name or @username..."
              value={props.discoverQ}
              onChangeText={props.onChangeDiscoverQ}
            />
          </View>
          <VitalButton label="Go" compact onPress={() => props.onSearchPeople()} />
        </View>
        {props.athletes.length === 0 ? (
          <EmptyState
            title="No athletes matched"
            description="Try a different name or clear the search query to browse athletes on VITAL."
            actionLabel="Show All"
            onAction={() => {
              props.onChangeDiscoverQ("");
              props.onSearchPeople("");
            }}
            accent="cyan"
          />
        ) : (
          props.athletes.map((a) => (
            <View key={a.user_id} style={styles.athleteRow}>
              <Pressable
                onPress={() => props.onPressAthlete(a.user_id)}
                accessibilityRole="button"
                style={{ flex: 1, minHeight: 44, justifyContent: "center" }}
              >
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{a.display_name}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  @{a.username ?? "athlete"} · Rank {formatNumber(a.level)} ({a.rank_title})
                </Text>
              </Pressable>
              <VitalButton
                label={a.is_chasing ? "Chasing" : "Chase"}
                variant={a.is_chasing ? "secondary" : "primary"}
                compact
                onPress={() => props.onToggleFollow(a)}
              />
            </View>
          ))
        )}
      </VitalBottomSheet>

      <VitalBottomSheet
        visible={Boolean(props.commentPost)}
        onClose={props.onCloseComments}
        title="Comments"
      >
        {props.sheetError ? <ErrorBanner message={props.sheetError} /> : null}
        {props.comments.length === 0 ? (
          <EmptyState
            title="No comments yet"
            description="Leave an encouraging note to support this milestone."
          />
        ) : (
          props.comments.map((c) => (
            <VitalSurface key={c.id} elevated style={{ gap: 2 }}>
              <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
                {c.author_name}
              </Text>
              <Text style={[TYPE.body, { color: palette.textPrimary }]}>{c.content}</Text>
            </VitalSurface>
          ))
        )}
        <View style={styles.searchRow}>
          <View style={{ flex: 1 }}>
            <VitalInput
              placeholder="Add an encouraging comment..."
              value={props.newComment}
              onChangeText={props.onChangeNewComment}
            />
          </View>
          <VitalButton label="Send" compact onPress={props.onSendComment} />
        </View>
      </VitalBottomSheet>

      <VitalBottomSheet
        visible={Boolean(props.activeStory)}
        onClose={props.onCloseStory}
        title={props.activeStory?.author_name}
        subtitle="24-hour Pulse Story"
      >
        <AchievementCard title="STORY" metric={props.activeStory?.title ?? ""} accent="ai" />
      </VitalBottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  searchRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  athleteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 6,
  },
});
