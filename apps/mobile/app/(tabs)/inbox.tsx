import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { MessageSquarePlus } from "lucide-react-native";
import { InboxThreadView } from "@/src/components/inbox/InboxThreadView";
import {
  type InboxPersonItem,
  NewConversationSheet,
} from "@/src/components/inbox/NewConversationSheet";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { type InboxConversation, type InboxMessage, vitalClient } from "@/src/lib/api";
import { formatInboxMessageType } from "@/src/lib/copy";
import { useTabContentPadding } from "@/src/lib/layout";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function InboxScreen() {
  const { userId } = useAuth();
  const { palette } = useTheme();
  const tabContentPadding = useTabContentPadding();

  const [conversations, setConversations] = useState<InboxConversation[]>([]);
  const [activeConv, setActiveConv] = useState<InboxConversation | null>(null);
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [people, setPeople] = useState<InboxPersonItem[]>([]);

  const loadConversations = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await vitalClient.getConversations();
      setConversations(res.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Inbox conversations.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadConversations();
    }, [loadConversations])
  );

  async function openNewChatSheet(): Promise<void> {
    setSheetError(null);
    setShowNewChat(true);
    try {
      const res = await vitalClient.discoverUsers("");
      setPeople(res.items);
    } catch (err) {
      setPeople([]);
      setSheetError(err instanceof Error ? err.message : "Could not load athletes.");
    }
  }

  async function openThread(conv: InboxConversation): Promise<void> {
    setErrorMsg(null);
    setActiveConv(conv);
    try {
      const res = await vitalClient.getMessages(conv.id);
      setMessages(res.items);
    } catch (err) {
      setMessages([]);
      setErrorMsg(err instanceof Error ? err.message : "Could not load messages.");
    }
  }

  async function sendTextMessage(): Promise<void> {
    if (!activeConv || !draft.trim() || sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      await vitalClient.sendMessage(activeConv.id, {
        message_type: "text",
        content: draft.trim(),
      });
      setDraft("");
      await Promise.all([openThread(activeConv), loadConversations()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  async function shareCard(
    kind: "shared_workout" | "shared_meal" | "shared_challenge",
    text: string
  ): Promise<void> {
    if (!activeConv || sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      await vitalClient.sendMessage(activeConv.id, {
        message_type: kind,
        content: text,
        attachment: { kind },
      });
      await Promise.all([openThread(activeConv), loadConversations()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not share card.");
    } finally {
      setSending(false);
    }
  }

  async function handleStartPersonChat(person: InboxPersonItem): Promise<void> {
    setSheetError(null);
    try {
      const conv = await vitalClient.startConversation([person.user_id]);
      setShowNewChat(false);
      await openThread({
        id: conv.id,
        title: person.display_name,
        is_group: false,
        status: "accepted",
        last_message: null,
        last_message_type: null,
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not start conversation.");
    }
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[TYPE.h1, { color: palette.textPrimary, flex: 1 }]} numberOfLines={1}>
          {activeConv ? activeConv.title : "Inbox"}
        </Text>
        {activeConv ? (
          <VitalButton
            label="All Chats"
            variant="secondary"
            compact
            onPress={() => setActiveConv(null)}
          />
        ) : (
          <Pressable
            onPress={() => void openNewChatSheet()}
            accessibilityRole="button"
            accessibilityLabel="Start new conversation"
            style={[styles.iconBtn, { backgroundColor: palette.accentLime }]}
          >
            <MessageSquarePlus size={19} color={palette.accentLimeInk} />
          </Pressable>
        )}
      </View>

      {errorMsg ? (
        <View style={styles.errorWrap}>
          <ErrorBanner
            message={errorMsg}
            onRetry={activeConv ? () => openThread(activeConv) : loadConversations}
          />
        </View>
      ) : null}

      {!activeConv ? (
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: tabContentPadding }]}>
          {conversations.length === 0 ? (
            <EmptyState
              title="No messages yet"
              description="Start a 1-to-1 or group conversation to share workouts, meals, and 7-day challenge invites."
              actionLabel="Start Conversation"
              onAction={() => void openNewChatSheet()}
            />
          ) : (
            conversations.map((conv) => (
              <Pressable
                key={conv.id}
                onPress={() => void openThread(conv)}
                accessibilityRole="button"
                accessibilityLabel={`Open conversation with ${conv.title}`}
              >
                <VitalSurface style={styles.convRow}>
                  <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]}>
                    <Text style={[TYPE.bodyStrong, { color: palette.accentLimeText }]}>
                      {conv.title.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                      {conv.title}
                    </Text>
                    <Text style={[TYPE.caption, { color: palette.textSecondary }]} numberOfLines={1}>
                      {conv.last_message ??
                        (conv.last_message_type
                          ? formatInboxMessageType(conv.last_message_type)
                          : "Tap to start chatting")}
                    </Text>
                  </View>
                </VitalSurface>
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : (
        <InboxThreadView
          userId={userId}
          messages={messages}
          draft={draft}
          onChangeDraft={setDraft}
          sending={sending}
          onSendText={() => void sendTextMessage()}
          onShareCard={(kind, text) => void shareCard(kind, text)}
        />
      )}

      <NewConversationSheet
        visible={showNewChat}
        onClose={() => setShowNewChat(false)}
        errorMsg={sheetError}
        onRetry={() => void openNewChatSheet()}
        people={people}
        onSelectPerson={(person) => void handleStartPersonChat(person)}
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
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  errorWrap: { paddingHorizontal: SPACING.xl, paddingBottom: SPACING.sm },
  scroll: { padding: SPACING.xl, gap: SPACING.md },
  convRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
