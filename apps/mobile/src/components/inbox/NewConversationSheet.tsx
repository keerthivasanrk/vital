import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { TYPE } from "@/src/theme/tokens";

export interface InboxPersonItem {
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
}

interface NewConversationSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly errorMsg: string | null;
  readonly onRetry: () => void;
  readonly people: readonly InboxPersonItem[];
  readonly onSelectPerson: (person: InboxPersonItem) => void;
}

export function NewConversationSheet({
  visible,
  onClose,
  errorMsg,
  onRetry,
  people,
  onSelectPerson,
}: NewConversationSheetProps) {
  const { palette } = useTheme();

  return (
    <VitalBottomSheet visible={visible} onClose={onClose} title="New Conversation">
      {errorMsg ? <ErrorBanner message={errorMsg} onRetry={onRetry} /> : null}
      {people.length === 0 ? (
        <EmptyState
          title="No other athletes found yet"
          description="When other registered athletes join, you can start a 1-to-1 conversation here."
        />
      ) : (
        people.map((p) => (
          <VitalSurface key={p.user_id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{p.display_name}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                @{p.username ?? "athlete"}
              </Text>
            </View>
            <VitalButton label="Message" compact onPress={() => onSelectPerson(p)} />
          </VitalSurface>
        ))
      )}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
});
