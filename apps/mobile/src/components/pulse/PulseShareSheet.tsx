import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { FeedPost, InboxConversation } from "@/src/lib/api";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface PulseShareSheetProps {
  readonly post: FeedPost | null;
  readonly conversations: readonly InboxConversation[];
  readonly sharingConvId: string | null;
  readonly sheetError: string | null;
  readonly onClose: () => void;
  readonly onSendToConversation: (convId: string) => void;
  readonly onOpenInbox: () => void;
}

export function PulseShareSheet({
  post,
  conversations,
  sharingConvId,
  sheetError,
  onClose,
  onSendToConversation,
  onOpenInbox,
}: PulseShareSheetProps) {
  const { palette } = useTheme();

  return (
    <VitalBottomSheet
      visible={Boolean(post)}
      onClose={onClose}
      title="Share to Inbox"
      subtitle={post ? `Post by ${post.author_name}` : undefined}
    >
      {sheetError ? <ErrorBanner message={sheetError} /> : null}
      {post ? (
        <VitalSurface elevated style={{ gap: 4 }}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Preview</Text>
          <Text style={[TYPE.body, { color: palette.textPrimary }]} numberOfLines={2}>
            {post.caption}
          </Text>
        </VitalSurface>
      ) : null}

      {conversations.length === 0 ? (
        <EmptyState
          title="No active Inbox chats yet"
          description="Open Inbox to start a conversation with another athlete first."
          actionLabel="Open Inbox"
          onAction={() => {
            onClose();
            onOpenInbox();
          }}
        />
      ) : (
        <View style={styles.list}>
          {conversations.map((conv) => (
            <VitalSurface key={conv.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{conv.title}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]} numberOfLines={1}>
                  {conv.last_message ?? "Direct conversation"}
                </Text>
              </View>
              <VitalButton
                testID={`share-send-${conv.id}`}
                label="Send"
                compact
                loading={sharingConvId === conv.id}
                onPress={() => onSendToConversation(conv.id)}
              />
            </VitalSurface>
          ))}
        </View>
      )}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
});
