import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Bell, BellOff, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { InboxConversation, MessageRequestAction } from "@/src/lib/api";
import { formatInboxMessageType, formatMessageRequestStatus } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface InboxThreadCardProps {
  readonly conversation: InboxConversation;
  readonly onOpen: (conv: InboxConversation) => void;
  readonly onToggleMute: (conv: InboxConversation) => void;
  readonly onRespondRequest: (convId: string, action: MessageRequestAction) => void;
}

export function InboxThreadCard({
  conversation,
  onOpen,
  onToggleMute,
  onRespondRequest,
}: InboxThreadCardProps) {
  const { palette } = useTheme();
  const effectiveStatus = conversation.participant_status ?? conversation.status;
  const isPending = effectiveStatus === "pending";
  const isMuted = Boolean(conversation.is_muted);

  return (
    <VitalSurface style={{ gap: SPACING.sm }}>
      <View style={styles.topRow}>
        <Pressable
          testID={`conv-open-${conversation.id}`}
          onPress={() => onOpen(conversation)}
          accessibilityRole="button"
          accessibilityLabel={`Open conversation with ${conversation.title}`}
          style={styles.mainPress}
        >
          <View style={[styles.avatar, { backgroundColor: palette.surfaceElevated }]}>
            <Text style={[TYPE.bodyStrong, { color: palette.accentLimeText }]}>
              {conversation.title.slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={styles.textBlock}>
            <View style={styles.titleRow}>
              <Text style={[TYPE.bodyStrong, styles.titleText, { color: palette.textPrimary }]}>
                {conversation.title}
              </Text>
              {conversation.has_coach_badge ? (
                <Badge
                  testID={`coach-badge-${conversation.id}`}
                  tone="ai"
                  label="Verified Coach"
                  icon={<ShieldCheck size={12} color={palette.accentAIText} />}
                />
              ) : null}
            </View>
            <Text style={[TYPE.caption, styles.previewText, { color: palette.textSecondary }]} numberOfLines={2}>
              {conversation.last_message ??
                (conversation.last_message_type
                  ? formatInboxMessageType(conversation.last_message_type)
                  : "Tap to start chatting")}
            </Text>
          </View>
        </Pressable>

        <Pressable
          testID={`mute-conv-${conversation.id}`}
          onPress={() => onToggleMute(conversation)}
          accessibilityRole="button"
          accessibilityLabel={isMuted ? "Unmute conversation" : "Mute conversation"}
          style={[styles.muteBtn, { backgroundColor: palette.surfaceElevated }]}
        >
          {isMuted ? (
            <BellOff size={16} color={palette.warningText} />
          ) : (
            <Bell size={16} color={palette.textSecondary} />
          )}
        </Pressable>
      </View>

      {isPending || conversation.warning === "suspicious_link" ? (
        <View style={styles.badgeRow}>
          {isPending ? (
            <Badge tone="info" label={formatMessageRequestStatus(effectiveStatus)} />
          ) : null}
          {conversation.warning === "suspicious_link" ? (
            <Badge tone="warning" label="Unverified External Link" />
          ) : null}
        </View>
      ) : null}

      {isPending ? (
        <View style={styles.requestActions}>
          <VitalButton
            testID={`accept-req-${conversation.id}`}
            label="Accept"
            compact
            style={styles.requestBtn}
            onPress={() => onRespondRequest(conversation.id, "accept")}
          />
          <VitalButton
            testID={`decline-req-${conversation.id}`}
            label="Decline"
            variant="secondary"
            compact
            style={styles.requestBtn}
            onPress={() => onRespondRequest(conversation.id, "decline")}
          />
          <VitalButton
            testID={`block-req-${conversation.id}`}
            label="Block"
            variant="danger"
            compact
            style={styles.requestBtn}
            onPress={() => onRespondRequest(conversation.id, "block")}
          />
        </View>
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  mainPress: { flex: 1, flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  textBlock: { flex: 1, flexShrink: 1, gap: 2 },
  titleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  titleText: { flexShrink: 1 },
  previewText: { flexShrink: 1 },
  muteBtn: { minWidth: 44, minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  requestActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 2 },
  requestBtn: { flexGrow: 1, minWidth: 92 },
});
