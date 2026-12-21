import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Check, Trash2 } from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachPendingAction } from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface VitaChatMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly action?: CoachPendingAction | null;
}

interface VitaChatMessagesProps {
  readonly messages: readonly VitaChatMessage[];
  readonly memories: readonly {
    readonly id: string;
    readonly memory_key: string;
    readonly memory_value: string;
  }[];
  readonly onConfirmAction: (msgId: string, action: CoachPendingAction) => void;
  readonly onDeleteMemory: (memoryId: string) => void;
}

export function VitaChatMessages({
  messages,
  memories,
  onConfirmAction,
  onDeleteMemory,
}: VitaChatMessagesProps) {
  const { palette } = useTheme();

  return (
    <>
      {messages.map((m) => {
        const pendingAction = m.action;
        return (
          <View
            key={m.id}
            style={[
              styles.bubble,
              {
                alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                backgroundColor: m.role === "user" ? palette.accentAI : palette.surface,
                borderColor: palette.borderSubtle,
              },
            ]}
          >
            <Text style={[TYPE.body, { color: m.role === "user" ? "#0A1017" : palette.textPrimary }]}>
              {m.text}
            </Text>

            {pendingAction ? (
              <View style={[styles.actionBox, { backgroundColor: palette.surfaceElevated }]}>
                <Text style={[TYPE.caption, { color: palette.accentAI, fontWeight: "700" }]}>
                  ACTION PREVIEW
                </Text>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  {pendingAction.title}
                </Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {pendingAction.summary}
                </Text>
                <VitalButton
                  label="Confirm & Apply"
                  variant="ai"
                  compact
                  icon={<Check size={15} color="#0A1017" />}
                  onPress={() => onConfirmAction(m.id, pendingAction)}
                />
              </View>
            ) : null}
          </View>
        );
      })}

      {memories.length > 0 ? (
        <VitalSurface style={{ gap: 8 }}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>APPROVED VITA MEMORY</Text>
          {memories.map((mem) => (
            <View key={mem.id} style={styles.memRow}>
              <Text style={[TYPE.secondary, { color: palette.textPrimary, flex: 1 }]}>
                • {mem.memory_value}
              </Text>
              <Pressable
                onPress={() => onDeleteMemory(mem.id)}
                accessibilityRole="button"
                accessibilityLabel={`Delete memory ${mem.memory_key}`}
                style={styles.deleteMemBtn}
              >
                <Trash2 size={15} color={palette.textMuted} />
              </Pressable>
            </View>
          ))}
        </VitalSurface>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: "88%",
    padding: 14,
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  actionBox: { padding: SPACING.md, borderRadius: RADII.md, gap: 6 },
  memRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  deleteMemBtn: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
});
