import React, { useCallback } from "react";
import { Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect } from "expo-router";
import { Bell, BellOff, MessageSquarePlus } from "lucide-react-native";
import { InboxThreadCard } from "@/src/components/inbox/InboxThreadCard";
import { InboxThreadView } from "@/src/components/inbox/InboxThreadView";
import { NewConversationSheet } from "@/src/components/inbox/NewConversationSheet";
import { useInboxState } from "@/src/components/inbox/useInboxState";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useAuth } from "@/src/context/AuthContext";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import type { InboxConversation } from "@/src/lib/api";
import { useTabContentPadding } from "@/src/lib/layout";
import { SPACING, TYPE } from "@/src/theme/tokens";

const InboxRowSeparator = () => <View style={styles.separator} />;

export default function InboxScreen() {
  const { token, userId } = useAuth();
  const { palette } = useTheme();
  const { t } = useLocale();
  const tabContentPadding = useTabContentPadding();
  const state = useInboxState(token, userId);
  const { loadConversations } = state;

  useFocusEffect(
    useCallback(() => {
      void loadConversations();
    }, [loadConversations])
  );

  const primaryConvs = state.conversations.filter(
    (c) => (c.participant_status ?? c.status) !== "pending"
  );
  const requestConvs = state.conversations.filter(
    (c) => (c.participant_status ?? c.status) === "pending"
  );
  const visibleConvs = state.inboxTab === "requests" ? requestConvs : primaryConvs;
  const activeConv = state.activeConv;

  const listHeader = (
    <View style={styles.listHeader}>
      <SegmentedControl
        testID="inbox-filter-tabs"
        value={state.inboxTab}
        onChange={state.setInboxTab}
        options={[
          { value: "primary", label: t("inbox.tabPrimary") },
          {
            value: "requests",
            label:
              requestConvs.length > 0
                ? `${t("inbox.tabRequests")} (${requestConvs.length})`
                : t("inbox.tabRequests"),
          },
        ]}
      />
    </View>
  );

  const emptyNode = (
    <EmptyState
      title={
        state.inboxTab === "requests"
          ? t("inbox.emptyRequestsTitle")
          : t("inbox.emptyMessagesTitle")
      }
      description={
        state.inboxTab === "requests"
          ? "Requests from athletes outside your circle stay here until you accept, decline, or block."
          : "Start a 1-to-1 or group conversation to share workouts, meals, and 7-day challenge invites."
      }
      actionLabel={state.inboxTab === "primary" ? "Start Conversation" : undefined}
      onAction={state.inboxTab === "primary" ? () => void state.openNewChatSheet() : undefined}
    />
  );

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[TYPE.h1, styles.headerTitle, { color: palette.textPrimary }]}>
          {activeConv ? activeConv.title : t("inbox.title")}
        </Text>
        {activeConv ? (
          <View style={styles.threadHeaderActions}>
            <Pressable
              testID="thread-mute-btn"
              onPress={() => void state.toggleMute(activeConv)}
              accessibilityRole="button"
              accessibilityLabel={
                activeConv.is_muted ? t("inbox.unmuteThread") : t("inbox.muteThread")
              }
              style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              {activeConv.is_muted ? (
                <BellOff size={18} color={palette.warningText} />
              ) : (
                <Bell size={18} color={palette.textPrimary} />
              )}
            </Pressable>
            <VitalButton
              label={t("inbox.allChats")}
              variant="secondary"
              compact
              onPress={() => state.setActiveConv(null)}
            />
          </View>
        ) : (
          <Pressable
            onPress={() => void state.openNewChatSheet()}
            accessibilityRole="button"
            accessibilityLabel="Start new conversation"
            style={[styles.iconBtn, { backgroundColor: palette.accentLime }]}
          >
            <MessageSquarePlus size={19} color={palette.accentLimeInk} />
          </Pressable>
        )}
      </View>

      {state.errorMsg ? (
        <View style={styles.errorWrap}>
          <ErrorBanner
            message={state.errorMsg}
            onRetry={activeConv ? () => void state.openThread(activeConv) : loadConversations}
          />
        </View>
      ) : null}

      {!activeConv ? (
        <FlashList<InboxConversation>
          testID="inbox-flash-list"
          data={visibleConvs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: SPACING.xl, paddingBottom: tabContentPadding }}
          ItemSeparatorComponent={InboxRowSeparator}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={emptyNode}
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={() => void loadConversations()}
              tintColor={palette.accentLimeText}
            />
          }
          renderItem={({ item }) => (
            <InboxThreadCard
              conversation={item}
              onOpen={(c) => void state.openThread(c)}
              onToggleMute={(c) => void state.toggleMute(c)}
              onRespondRequest={(cid, act) => void state.respondRequest(cid, act)}
            />
          )}
        />
      ) : (
        <InboxThreadView
          conversation={activeConv}
          userId={userId}
          messages={state.messages}
          draft={state.draft}
          onChangeDraft={(val) => {
            state.setDraft(val);
            state.realtime.sendTyping(activeConv.id, val.trim().length > 0);
          }}
          sending={state.sending}
          isPeerTyping={state.realtime.isPeerTyping}
          onSendText={() => void state.sendTextMessage()}
          onShareCard={(kind, text) => void state.shareCard(kind, text)}
          onReactMessage={(mid, react) => void state.reactToMessage(mid, react)}
          onRespondRequest={(cid, act) => void state.respondRequest(cid, act)}
        />
      )}

      <NewConversationSheet
        visible={state.showNewChat}
        onClose={() => state.setShowNewChat(false)}
        errorMsg={state.sheetError}
        onRetry={() => void state.openNewChatSheet()}
        people={state.people}
        onSelectPerson={(person) => void state.startPersonChat(person)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 56,
    gap: 12,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  headerTitle: { flexGrow: 1, flexShrink: 1, minWidth: 140 },
  threadHeaderActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, flexShrink: 1 },
  iconBtn: { minWidth: 44, minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  errorWrap: { paddingHorizontal: SPACING.xl, paddingBottom: SPACING.sm },
  listHeader: { marginBottom: SPACING.md },
  separator: { height: SPACING.md },
});
