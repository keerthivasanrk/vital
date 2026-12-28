import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Flag, Trash2 } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { FeedPost } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { TYPE } from "@/src/theme/tokens";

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
  readonly user_id?: string;
  readonly author_name: string;
  readonly content: string;
}

interface PulseSheetsProps {
  readonly currentUserId: string | null;
  readonly sheetError: string | null;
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
  readonly onDeleteComment: (postId: string, commentId: string) => void;
  readonly onReportComment: (commentId: string) => void;
}

export function PulseSheets(props: PulseSheetsProps) {
  const { palette } = useTheme();

  return (
    <>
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
          props.comments.map((c) => {
            const ownComment = Boolean(
              props.currentUserId && c.user_id && c.user_id === props.currentUserId
            );
            return (
              <VitalSurface key={c.id} elevated style={styles.commentRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[TYPE.caption, { color: palette.accentLimeText, fontWeight: "700" }]}>
                    {c.author_name}
                  </Text>
                  <Text style={[TYPE.body, { color: palette.textPrimary }]}>{c.content}</Text>
                </View>
                {ownComment && props.commentPost ? (
                  <Pressable
                    testID={`delete-comment-${c.id}`}
                    onPress={() => props.onDeleteComment(props.commentPost!.id, c.id)}
                    accessibilityRole="button"
                    accessibilityLabel="Delete comment"
                    style={styles.commentAction}
                  >
                    <Trash2 size={15} color={palette.errorText} />
                  </Pressable>
                ) : (
                  <Pressable
                    testID={`report-comment-${c.id}`}
                    onPress={() => props.onReportComment(c.id)}
                    accessibilityRole="button"
                    accessibilityLabel="Report comment"
                    style={styles.commentAction}
                  >
                    <Flag size={15} color={palette.textMuted} />
                  </Pressable>
                )}
              </VitalSurface>
            );
          })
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
    </>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  athleteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 6,
  },
  commentRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  commentAction: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
});
