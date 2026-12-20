import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Dumbbell, MessageSquarePlus, Send, Trophy, Utensils } from "lucide-react-native";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { InboxConversation, InboxMessage, vitalClient } from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function InboxScreen() {
  const { userId } = useAuth();
  const { palette } = useTheme();

  const [conversations, setConversations] = useState<InboxConversation[]>([]);
  const [activeConv, setActiveConv] = useState<InboxConversation | null>(null);
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [showNewChat, setShowNewChat] = useState(false);
  const [people, setPeople] = useState<
    Array<{ user_id: string; display_name: string; username: string | null }>
  >([]);

  const loadConversations = useCallback(async () => {
    const res = await vitalClient.getConversations();
    setConversations(res.items);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadConversations();
    }, [loadConversations])
  );

  async function openThread(conv: InboxConversation) {
    setActiveConv(conv);
    const res = await vitalClient.getMessages(conv.id);
    setMessages(res.items);
  }

  async function sendTextMessage() {
    if (!activeConv || !draft.trim()) return;
    await vitalClient.sendMessage(activeConv.id, { message_type: "text", content: draft.trim() });
    setDraft("");
    await openThread(activeConv);
    await loadConversations();
  }

  async function shareCard(kind: "shared_workout" | "shared_meal" | "shared_challenge", text: string) {
    if (!activeConv) return;
    await vitalClient.sendMessage(activeConv.id, {
      message_type: kind,
      content: text,
      attachment: { kind },
    });
    await openThread(activeConv);
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[TYPE.h1, { color: palette.textPrimary }]}>
          {activeConv ? activeConv.title : "Inbox"}
        </Text>
        {activeConv ? (
          <VitalButton label="All Chats" variant="secondary" compact onPress={() => setActiveConv(null)} />
        ) : (
          <Pressable
            onPress={async () => {
              setShowNewChat(true);
              const res = await vitalClient.discoverUsers("");
              setPeople(res.items);
            }}
            style={[styles.iconBtn, { backgroundColor: palette.accentLime }]}
          >
            <MessageSquarePlus size={19} color={palette.accentLimeInk} />
          </Pressable>
        )}
      </View>

      {!activeConv ? (
        <ScrollView contentContainerStyle={styles.scroll}>
          {conversations.length === 0 ? (
            <VitalSurface style={{ gap: 10 }}>
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>No messages yet</Text>
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                Start a 1-to-1 or group conversation to share workouts, meals, and 7-day challenge invites.
              </Text>
              <VitalButton
                label="Start Conversation"
                onPress={async () => {
                  setShowNewChat(true);
                  const res = await vitalClient.discoverUsers("");
                  setPeople(res.items);
                }}
              />
            </VitalSurface>
          ) : (
            conversations.map((conv) => (
              <Pressable key={conv.id} onPress={() => openThread(conv)}>
                <VitalSurface style={styles.convRow}>
                  <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]}>
                    <Text style={[TYPE.bodyStrong, { color: palette.accentLime }]}>
                      {conv.title.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{conv.title}</Text>
                    <Text style={[TYPE.caption, { color: palette.textSecondary }]} numberOfLines={1}>
                      {conv.last_message ?? "Tap to start chatting"}
                    </Text>
                  </View>
                </VitalSurface>
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll}>
            {messages.map((m) => {
              const mine = m.sender_user_id === userId;
              return (
                <View
                  key={m.id}
                  style={[
                    styles.bubble,
                    {
                      alignSelf: mine ? "flex-end" : "flex-start",
                      backgroundColor: mine ? palette.accentLime : palette.surfaceElevated,
                    },
                  ]}
                >
                  {m.message_type !== "text" && (
                    <Text
                      style={[
                        TYPE.caption,
                        { color: mine ? palette.accentLimeInk : palette.accentCyan, marginBottom: 2 },
                      ]}
                    >
                      {m.message_type.replace("_", " ").toUpperCase()}
                    </Text>
                  )}
                  <Text style={[TYPE.body, { color: mine ? palette.accentLimeInk : palette.textPrimary }]}>
                    {m.content}
                  </Text>
                </View>
              );
            })}
          </ScrollView>

          <View style={[styles.composerBar, { backgroundColor: palette.surface, borderTopColor: palette.borderSubtle }]}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => shareCard("shared_workout", "Shared today's workout plan with you!")}
                style={[styles.sharePill, { backgroundColor: palette.surfaceElevated }]}
              >
                <Dumbbell size={13} color={palette.accentLime} />
                <Text style={[TYPE.caption, { color: palette.textPrimary }]}>Workout</Text>
              </Pressable>
              <Pressable
                onPress={() => shareCard("shared_meal", "Shared my high-protein meal card!")}
                style={[styles.sharePill, { backgroundColor: palette.surfaceElevated }]}
              >
                <Utensils size={13} color={palette.accentCyan} />
                <Text style={[TYPE.caption, { color: palette.textPrimary }]}>Meal</Text>
              </Pressable>
              <Pressable
                onPress={() => shareCard("shared_challenge", "Join my 7-Day Consistency Battle!")}
                style={[styles.sharePill, { backgroundColor: palette.surfaceElevated }]}
              >
                <Trophy size={13} color={palette.accentAI} />
                <Text style={[TYPE.caption, { color: palette.textPrimary }]}>Challenge</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <VitalInput placeholder="Message..." value={draft} onChangeText={setDraft} />
              </View>
              <Pressable onPress={sendTextMessage} style={[styles.iconBtn, { backgroundColor: palette.accentLime }]}>
                <Send size={18} color={palette.accentLimeInk} />
              </Pressable>
            </View>
          </View>
        </View>
      )}

      <VitalBottomSheet visible={showNewChat} onClose={() => setShowNewChat(false)} title="New Conversation">
        {people.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            No other registered athletes found yet. Register a second account to message each other!
          </Text>
        ) : (
          people.map((p) => (
            <VitalSurface key={p.user_id} style={styles.convRow}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{p.display_name}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>@{p.username ?? "athlete"}</Text>
              </View>
              <VitalButton
                label="Message"
                compact
                onPress={async () => {
                  const conv = await vitalClient.startConversation([p.user_id]);
                  setShowNewChat(false);
                  await openThread({
                    id: conv.id,
                    title: p.display_name,
                    is_group: false,
                    status: "accepted",
                    last_message: null,
                    last_message_type: null,
                    updated_at: new Date().toISOString(),
                  });
                }}
              />
            </VitalSurface>
          ))
        )}
      </VitalBottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  scroll: { padding: SPACING.xl, gap: SPACING.md },
  convRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  bubble: { maxWidth: "82%", paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADII.lg },
  composerBar: { padding: SPACING.md, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  sharePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
});
