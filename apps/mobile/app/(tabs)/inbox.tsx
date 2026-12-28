import React, { useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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
import { useTheme } from "@/src/context/ThemeContext";
import { useTabContentPadding } from "@/src/lib/layout";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function InboxScreen() {
  const { token, userId } = useAuth();
  const { palette } = useTheme();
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

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[TYPE.h1, { color: palette.textPrimary, flex: 1 }]} numberOfLines={1}>
          {activeConv ? activeConv.title : "Inbox"}
        </Text>
        {activeConv ? (
          <View style={styles.threadHeaderActions}>
            <Pressable
              testID="thread-mute-btn"
              onPress={() => void state.toggleMute(activeConv)}
              accessibilityRole="button"
              accessibilityLabel={activeConv.is_muted ? "Unmute conversation" : "Mute conversation"}
              style={[styles.iconBtn, { backgroundColor: palette.surfaceElevated }]}
            >
              {activeConv.is_muted ? (
                <BellOff size={18} color={palette.warningText} />
              ) : (
                <Bell size={18} color={palette.textPrimary} />
              )}
            </Pressable>
            <VitalButton
              label="All Chats"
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
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: tabContentPadding }]}>
          <SegmentedControl
            testID="inbox-filter-tabs"
            value={state.inboxTab}
            onChange={state.setInboxTab}
            options={[
              { value: "primary", label: "Primary" },
              {
                value: "requests",
                label: requestConvs.length > 0 ? `Requests (${requestConvs.length})` : "Requests",
              },
            ]}
          />
          {visibleConvs.length === 0 ? (
            <EmptyState
              title={state.inboxTab === "requests" ? "No pending message requests" : "No messages yet"}
              description={
                state.inboxTab === "requests"
                  ? "Requests from athletes outside your circle stay here until you accept, decline, or block."
                  : "Start a 1-to-1 or group conversation to share workouts, meals, and 7-day challenge invites."
              }
              actionLabel={state.inboxTab === "primary" ? "Start Conversation" : undefined}
              onAction={state.inboxTab === "primary" ? () => void state.openNewChatSheet() : undefined}
            />
          ) : (
            visibleConvs.map((conv) => (
              <InboxThreadCard
                key={conv.id}
                conversation={conv}
                onOpen={(c) => void state.openThread(c)}
                onToggleMute={(c) => void state.toggleMute(c)}
                onRespondRequest={(cid, act) => void state.respondRequest(cid, act)}
              />
            ))
          )}
        </ScrollView>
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
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  threadHeaderActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  errorWrap: { paddingHorizontal: SPACING.xl, paddingBottom: SPACING.sm },
  scroll: { padding: SPACING.xl, gap: SPACING.md },
});
