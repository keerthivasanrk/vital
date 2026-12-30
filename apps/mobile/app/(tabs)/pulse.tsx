import React, { useCallback } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { Plus, Search, Trophy, Wifi } from "lucide-react-native";
import { PulseModals } from "@/src/components/pulse/PulseModals";
import { PulsePostCard } from "@/src/components/pulse/PulsePostCard";
import { PulseStoriesStrip } from "@/src/components/pulse/PulseStoriesStrip";
import { type PulseTabId, usePulseState } from "@/src/components/pulse/usePulseState";
import { Chip } from "@/src/components/ui/Chip";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useAuth } from "@/src/context/AuthContext";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import type { FeedPost } from "@/src/lib/api";
import { useTabContentPadding } from "@/src/lib/layout";
import { SPACING, TYPE } from "@/src/theme/tokens";

const PULSE_TABS: readonly { readonly id: PulseTabId; readonly labelKey: string }[] = [
  { id: "for_you", labelKey: "pulse.tabForYou" },
  { id: "following", labelKey: "pulse.tabFollowing" },
  { id: "clips", labelKey: "pulse.tabClips" },
  { id: "saved", labelKey: "pulse.tabSaved" },
];

const PulseItemSeparator = () => <View style={styles.separator} />;

export default function PulseScreen() {
  const router = useRouter();
  const { userId } = useAuth();
  const { palette } = useTheme();
  const { t } = useLocale();
  const tabContentPadding = useTabContentPadding();
  const state = usePulseState(userId);
  const { loadPulse } = state;

  useFocusEffect(
    useCallback(() => {
      void loadPulse();
    }, [loadPulse])
  );

  const showStories = state.tab !== "clips" && state.tab !== "saved";
  const listHeader =
    state.errorMsg || showStories ? (
      <View style={styles.listHeader}>
        {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={state.loadPulse} /> : null}
        {showStories ? (
          <PulseStoriesStrip
            stories={state.stories}
            seenStories={state.seenStories}
            onAddStory={() => {
              state.setSheetError(null);
              state.setShowStoryCreator(true);
            }}
            onOpenStory={(st) => void state.openStory(st)}
          />
        ) : null}
      </View>
    ) : null;

  const emptyNode = (
    <EmptyState
      title={
        state.tab === "saved"
          ? "No saved posts yet"
          : state.tab === "clips"
            ? "No clips yet"
            : "Your Pulse feed is ready"
      }
      description="Share a Flex achievement card, a workout clip, or find athletes to chase using the Search button above."
      actionLabel="Create First Post"
      onAction={() => {
        state.setSheetError(null);
        state.setShowComposer(true);
      }}
    />
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.topBar}>
        <Text style={[TYPE.h1, { color: palette.textPrimary, letterSpacing: -0.5 }]}>
          {t("pulse.title")}
        </Text>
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
            testID="pulse-create-post-btn"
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
          {PULSE_TABS.map((tabItem) => {
            const active = state.tab === tabItem.id;
            return (
              <Pressable
                key={tabItem.id}
                testID={`pulse-tab-${tabItem.id}`}
                onPress={() => state.setTab(tabItem.id)}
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
                  {t(tabItem.labelKey)}
                </Text>
              </Pressable>
            );
          })}
          <Chip
            testID="pulse-data-saver-toggle"
            label={state.dataSaver ? t("pulse.dataSaverOn") : t("pulse.dataSaver")}
            selected={state.dataSaver}
            domain="flow"
            icon={<Wifi size={14} color={palette.accentCyan} />}
            onPress={() => state.setDataSaver((prev) => !prev)}
          />
        </ScrollView>
      </View>

      <FlashList<FeedPost>
        testID="pulse-flash-list"
        data={state.posts}
        keyExtractor={(item) => item.id}
        getItemType={(item) => item.post_type}
        contentContainerStyle={{ padding: SPACING.xl, paddingBottom: tabContentPadding }}
        ItemSeparatorComponent={PulseItemSeparator}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={emptyNode}
        refreshControl={
          <RefreshControl
            refreshing={state.refreshing}
            onRefresh={() => void state.loadPulse()}
            tintColor={palette.accentLimeText}
          />
        }
        renderItem={({ item }) => (
          <PulsePostCard
            post={item}
            currentUserId={userId}
            dataSaver={state.dataSaver}
            mutedClips={state.mutedClips}
            onToggleMute={() => state.setMutedClips((prev) => !prev)}
            onPressAuthor={(uid) =>
              router.push({ pathname: "/social-profile", params: { userId: uid } })
            }
            onDelete={(postId) => void state.deleteOwnPost(postId)}
            onReport={(postId) => void state.reportContentItem("post", postId)}
            onReact={(post) => void state.toggleReaction(post)}
            onOpenComments={(post) => void state.openComments(post)}
            onShareToInbox={(post) => void state.openShareToInbox(post)}
            onToggleSave={(postId) => void state.toggleSavePost(postId)}
          />
        )}
      />

      <PulseModals
        state={state}
        currentUserId={userId}
        onOpenProfile={(uid) => router.push({ pathname: "/social-profile", params: { userId: uid } })}
        onOpenInbox={() => router.push("/(tabs)/inbox")}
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
  tabRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.xl,
    gap: 14,
    marginBottom: SPACING.xs,
  },
  tabPill: { minWidth: 56, minHeight: 44, paddingHorizontal: 6, justifyContent: "center" },
  listHeader: { gap: SPACING.lg, marginBottom: SPACING.lg },
  separator: { height: SPACING.lg },
});
