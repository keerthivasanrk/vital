import React, { useCallback } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Plus, Search, Trophy } from "lucide-react-native";
import { PulsePostCard } from "@/src/components/pulse/PulsePostCard";
import { PulseSheets } from "@/src/components/pulse/PulseSheets";
import { PulseStoriesStrip } from "@/src/components/pulse/PulseStoriesStrip";
import { type PulseTabId, usePulseState } from "@/src/components/pulse/usePulseState";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useTheme } from "@/src/context/ThemeContext";
import { useTabContentPadding } from "@/src/lib/layout";
import { SPACING, TYPE } from "@/src/theme/tokens";

const PULSE_TABS: readonly { readonly id: PulseTabId; readonly label: string }[] = [
  { id: "for_you", label: "For You" },
  { id: "following", label: "Following" },
  { id: "clips", label: "Clips" },
];

export default function PulseScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const tabContentPadding = useTabContentPadding();
  const state = usePulseState();
  const { loadPulse } = state;

  useFocusEffect(
    useCallback(() => {
      void loadPulse();
    }, [loadPulse])
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.topBar}>
        <Text style={[TYPE.h1, { color: palette.textPrimary, letterSpacing: -0.5 }]}>PULSE</Text>
        <View style={styles.topActions}>
          <Pressable
            onPress={() => {
              state.setSheetError(null);
              state.setShowDiscover(true);
              void state.searchPeople();
            }}
            accessibilityRole="button"
            accessibilityLabel="Discover athletes"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Search size={18} color={palette.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => router.push("/battles")}
            accessibilityRole="button"
            accessibilityLabel="Battles and leaderboards"
            style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
          >
            <Trophy size={18} color={palette.accentLimeText} />
          </Pressable>
          <Pressable
            onPress={() => {
              state.setSheetError(null);
              state.setShowComposer(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Create post"
            style={[styles.iconBtn, { backgroundColor: palette.accentLime }]}
          >
            <Plus size={19} color={palette.accentLimeInk} />
          </Pressable>
        </View>
      </View>

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {PULSE_TABS.map((t) => {
            const active = state.tab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => state.setTab(t.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.tabPill,
                  {
                    borderBottomColor: active ? palette.accentLime : "transparent",
                    borderBottomWidth: 2,
                  },
                ]}
              >
                <Text
                  style={[
                    TYPE.bodyStrong,
                    { color: active ? palette.textPrimary : palette.textSecondary },
                  ]}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: tabContentPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={state.refreshing}
            onRefresh={() => void state.loadPulse()}
            tintColor={palette.accentLimeText}
          />
        }
      >
        {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={state.loadPulse} /> : null}

        {state.tab !== "clips" ? (
          <PulseStoriesStrip
            stories={state.stories}
            seenStories={state.seenStories}
            onAddStory={() => void state.createQuickStory()}
            onOpenStory={(st) => {
              state.setSeenStories((prev) => ({ ...prev, [st.id]: true }));
              state.setActiveStory(st);
            }}
          />
        ) : null}

        {state.posts.length === 0 ? (
          <EmptyState
            title={state.tab === "clips" ? "No clips yet" : "Your Pulse feed is ready"}
            description="Share a Flex achievement card, a workout clip, or find athletes to chase using the Search button above."
            actionLabel="Create First Post"
            onAction={() => {
              state.setSheetError(null);
              state.setShowComposer(true);
            }}
          />
        ) : (
          state.posts.map((p) => (
            <PulsePostCard
              key={p.id}
              post={p}
              mutedClips={state.mutedClips}
              onToggleMute={() => state.setMutedClips((prev) => !prev)}
              onPressAuthor={(uid) =>
                router.push({ pathname: "/social-profile", params: { userId: uid } })
              }
              onReport={(postId) => void state.reportPost(postId)}
              onReact={(postId) => void state.reactPost(postId)}
              onOpenComments={(post) => void state.openComments(post)}
              onShareToInbox={() => router.push("/(tabs)/inbox")}
              onToggleSave={(postId) => void state.toggleSavePost(postId)}
            />
          ))
        )}
      </ScrollView>

      <PulseSheets
        sheetError={state.sheetError}
        showComposer={state.showComposer}
        onCloseComposer={() => state.setShowComposer(false)}
        postType={state.postType}
        onSelectPostType={state.setPostType}
        cardMetric={state.cardMetric}
        onChangeCardMetric={state.setCardMetric}
        caption={state.caption}
        onChangeCaption={state.setCaption}
        visibility={state.visibility}
        onSelectVisibility={state.setVisibility}
        publishing={state.publishing}
        onPublish={() => void state.publishPost()}
        showDiscover={state.showDiscover}
        onCloseDiscover={() => state.setShowDiscover(false)}
        discoverQ={state.discoverQ}
        onChangeDiscoverQ={state.setDiscoverQ}
        onSearchPeople={(q) => void state.searchPeople(q)}
        athletes={state.athletes}
        onPressAthlete={(uid) => {
          state.setShowDiscover(false);
          router.push({ pathname: "/social-profile", params: { userId: uid } });
        }}
        onToggleFollow={(athlete) => void state.toggleFollow(athlete)}
        commentPost={state.commentPost}
        onCloseComments={() => state.setCommentPost(null)}
        comments={state.comments}
        newComment={state.newComment}
        onChangeNewComment={state.setNewComment}
        onSendComment={() => void state.sendComment()}
        activeStory={state.activeStory}
        onCloseStory={() => state.setActiveStory(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  topActions: { flexDirection: "row", gap: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  tabRow: { flexDirection: "row", paddingHorizontal: SPACING.xl, gap: 16, marginBottom: SPACING.xs },
  tabPill: { minWidth: 68, minHeight: 44, paddingHorizontal: 8, justifyContent: "center" },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
});
