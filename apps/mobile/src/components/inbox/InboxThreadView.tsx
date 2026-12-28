import React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Dumbbell, Send, Trophy, Utensils } from "lucide-react-native";
import { InboxMessageBubble } from "@/src/components/inbox/InboxMessageBubble";
import { Banner } from "@/src/components/ui/Banner";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import type { InboxConversation, InboxMessage, MessageRequestAction } from "@/src/lib/api";
import { VITA_ORB_CLEARANCE } from "@/src/lib/layout";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface InboxThreadViewProps {
  readonly conversation: InboxConversation;
  readonly userId: string | null;
  readonly messages: readonly InboxMessage[];
  readonly draft: string;
  readonly onChangeDraft: (val: string) => void;
  readonly sending: boolean;
  readonly isPeerTyping: boolean;
  readonly onSendText: () => void;
  readonly onShareCard: (
    kind: "shared_workout" | "shared_meal" | "shared_challenge",
    text: string
  ) => void;
  readonly onReactMessage: (messageId: string, reaction: string) => void;
  readonly onRespondRequest: (convId: string, action: MessageRequestAction) => void;
}

export function InboxThreadView({
  conversation,
  userId,
  messages,
  draft,
  onChangeDraft,
  sending,
  isPeerTyping,
  onSendText,
  onShareCard,
  onReactMessage,
  onRespondRequest,
}: InboxThreadViewProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomComposerPadding = Math.max(insets.bottom, VITA_ORB_CLEARANCE);
  const isPending = (conversation.participant_status ?? conversation.status) === "pending";

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        {messages.length === 0 ? (
          <EmptyState
            title="No messages in this thread yet"
            description="Say hello or share a workout, meal, or 7-day challenge card using the quick pills below."
          />
        ) : (
          messages.map((m) => (
            <InboxMessageBubble
              key={m.id}
              message={m}
              isMine={m.sender_user_id === userId}
              onReact={onReactMessage}
            />
          ))
        )}
        {isPeerTyping ? (
          <View
            testID="inbox-typing-indicator"
            style={[styles.typingPill, { backgroundColor: palette.surfaceElevated }]}
          >
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Typing...</Text>
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.composerBar,
          {
            backgroundColor: palette.surface,
            borderTopColor: palette.borderSubtle,
            paddingBottom: bottomComposerPadding,
          },
        ]}
      >
        {isPending ? (
          <View style={{ gap: SPACING.sm }}>
            <Banner
              tone="info"
              title="Message Request"
              message="Accept this message request above before replying."
            />
            <View style={styles.reqActions}>
              <VitalButton
                label="Accept"
                compact
                style={{ flex: 1 }}
                onPress={() => onRespondRequest(conversation.id, "accept")}
              />
              <VitalButton
                label="Decline"
                variant="secondary"
                compact
                style={{ flex: 1 }}
                onPress={() => onRespondRequest(conversation.id, "decline")}
              />
              <VitalButton
                label="Block"
                variant="danger"
                compact
                style={{ flex: 1 }}
                onPress={() => onRespondRequest(conversation.id, "block")}
              />
            </View>
          </View>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.shareRow}
            >
              <Pressable
                onPress={() => onShareCard("shared_workout", "Shared today's workout plan with you!")}
                disabled={sending}
                accessibilityRole="button"
                accessibilityLabel="Share workout card"
                style={[styles.sharePill, { backgroundColor: palette.surfaceElevated }]}
              >
                <Dumbbell size={14} color={palette.accentLimeText} />
                <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "600" }]}>
                  Workout
                </Text>
              </Pressable>
              <Pressable
                onPress={() => onShareCard("shared_meal", "Shared my high-protein meal card!")}
                disabled={sending}
                accessibilityRole="button"
                accessibilityLabel="Share meal card"
                style={[styles.sharePill, { backgroundColor: palette.surfaceElevated }]}
              >
                <Utensils size={14} color={palette.accentCyan} />
                <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "600" }]}>
                  Meal
                </Text>
              </Pressable>
              <Pressable
                onPress={() => onShareCard("shared_challenge", "Join my 7-Day Consistency Battle!")}
                disabled={sending}
                accessibilityRole="button"
                accessibilityLabel="Share challenge invite"
                style={[styles.sharePill, { backgroundColor: palette.surfaceElevated }]}
              >
                <Trophy size={14} color={palette.accentAI} />
                <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "600" }]}>
                  Challenge
                </Text>
              </Pressable>
            </ScrollView>
            <View style={styles.inputRow}>
              <View style={styles.flex}>
                <VitalInput placeholder="Message..." value={draft} onChangeText={onChangeDraft} />
              </View>
              <Pressable
                testID="inbox-send-btn"
                onPress={onSendText}
                disabled={sending}
                accessibilityRole="button"
                accessibilityLabel="Send message"
                style={[
                  styles.sendBtn,
                  { backgroundColor: palette.accentLime, opacity: sending ? 0.6 : 1 },
                ]}
              >
                <Send size={18} color={palette.accentLimeInk} />
              </Pressable>
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.md },
  typingPill: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  composerBar: { padding: SPACING.md, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  reqActions: { flexDirection: "row", gap: 8 },
  shareRow: { flexDirection: "row", gap: 8 },
  sharePill: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
  },
  inputRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  sendBtn: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
