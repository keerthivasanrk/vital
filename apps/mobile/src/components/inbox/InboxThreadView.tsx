import React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Dumbbell, Send, Trophy, Utensils } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import type { InboxMessage } from "@/src/lib/api";
import { formatInboxMessageType } from "@/src/lib/copy";
import { VITA_ORB_CLEARANCE } from "@/src/lib/layout";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface InboxThreadViewProps {
  readonly userId: string | null;
  readonly messages: readonly InboxMessage[];
  readonly draft: string;
  readonly onChangeDraft: (val: string) => void;
  readonly sending: boolean;
  readonly onSendText: () => void;
  readonly onShareCard: (
    kind: "shared_workout" | "shared_meal" | "shared_challenge",
    text: string
  ) => void;
}

export function InboxThreadView({
  userId,
  messages,
  draft,
  onChangeDraft,
  sending,
  onSendText,
  onShareCard,
}: InboxThreadViewProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomComposerPadding = Math.max(insets.bottom, VITA_ORB_CLEARANCE);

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
          messages.map((m) => {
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
                {m.message_type !== "text" ? (
                  <Text
                    style={[
                      TYPE.caption,
                      {
                        color: mine ? palette.accentLimeInk : palette.accentCyan,
                        fontWeight: "700",
                        marginBottom: 2,
                      },
                    ]}
                  >
                    {formatInboxMessageType(m.message_type)}
                  </Text>
                ) : null}
                <Text style={[TYPE.body, { color: mine ? palette.accentLimeInk : palette.textPrimary }]}>
                  {m.content}
                </Text>
              </View>
            );
          })
        )}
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shareRow}>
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
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.md },
  bubble: { maxWidth: "82%", paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADII.lg },
  composerBar: { padding: SPACING.md, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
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
