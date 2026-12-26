import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Brain, ChevronRight } from "lucide-react-native";
import { ChatBubble } from "@/src/components/ui/ChatBubble";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { VitaActionPreviewCard } from "@/src/components/vita/VitaActionPreviewCard";
import { VitaRichCards } from "@/src/components/vita/VitaRichCards";
import { VitaSafetyCard } from "@/src/components/vita/VitaSafetyCard";
import type { VitaChatMessage } from "@/src/components/vita/vitaTypes";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachActionPreview, CoachMemoryItem } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface VitaChatMessagesProps {
  readonly messages: readonly VitaChatMessage[];
  readonly memories: readonly CoachMemoryItem[];
  readonly busyPreviewId: string | null;
  readonly onConfirmPreview: (msgId: string, preview: CoachActionPreview) => void;
  readonly onEditPreview: (
    msgId: string,
    previewId: string,
    nextPayload: Record<string, unknown>,
    nextTitle: string
  ) => void;
  readonly onCancelPreview: (msgId: string, previewId: string) => void;
  readonly onUndoPreview: (msgId: string, previewId: string) => void;
  readonly onRetryPrompt: (prompt: string) => void;
  readonly onNavigate: (path: "/fuel" | "/train" | "/battles" | "/scientific-references") => void;
  readonly onOpenMemoryManager: () => void;
}

export function VitaChatMessages({
  messages,
  memories,
  busyPreviewId,
  onConfirmPreview,
  onEditPreview,
  onCancelPreview,
  onUndoPreview,
  onRetryPrompt,
  onNavigate,
  onOpenMemoryManager,
}: VitaChatMessagesProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.list}>
      {messages.map((m) => {
        const safetyCard = m.richCards?.find((c) => c.card_type === "SafetyCard");
        const hasSafety = Boolean(safetyCard || m.safetyEscalation?.triggered);
        const nonSafetyCards = (m.richCards ?? []).filter((c) => c.card_type !== "SafetyCard");
        const hasRichFooter = hasSafety || nonSafetyCards.length > 0 || Boolean(m.actionPreview);

        const richFooter = hasRichFooter ? (
          <View style={styles.footerStack}>
            {hasSafety ? (
              <VitaSafetyCard
                card={safetyCard?.card_type === "SafetyCard" ? safetyCard : undefined}
                safetyEscalation={m.safetyEscalation}
                onOpenReferences={() => onNavigate("/scientific-references")}
              />
            ) : null}
            {nonSafetyCards.length > 0 ? (
              <VitaRichCards cards={nonSafetyCards} onNavigate={onNavigate} />
            ) : null}
            {m.actionPreview ? (
              <VitaActionPreviewCard
                preview={m.actionPreview}
                busy={busyPreviewId === m.actionPreview.id}
                cancelled={Boolean(m.cancelledPreview)}
                onConfirm={(pv) => onConfirmPreview(m.id, pv)}
                onEdit={(pvId, nextPayload, nextTitle) =>
                  onEditPreview(m.id, pvId, nextPayload, nextTitle)
                }
                onCancel={(pvId) => onCancelPreview(m.id, pvId)}
                onUndo={(pvId) => onUndoPreview(m.id, pvId)}
              />
            ) : null}
          </View>
        ) : undefined;

        return (
          <ChatBubble
            key={m.id}
            testID={`vita-msg-${m.id}`}
            role={m.role}
            message={m.text}
            toolStatus={m.toolStatus}
            citationLabel={m.citationLabel}
            loading={m.loading}
            error={m.error}
            onRetry={m.retryPrompt ? () => onRetryPrompt(m.retryPrompt as string) : undefined}
            richFooter={richFooter}
          />
        );
      })}

      <Pressable
        onPress={onOpenMemoryManager}
        testID="vita-memories-shortcut"
        accessibilityRole="button"
        accessibilityLabel={`${i18n.t("vita.memoryTitle")} (${memories.length})`}
        style={styles.shortcutWrap}
      >
        <VitalSurface style={styles.memoryShortcut}>
          <View style={styles.memoryLeft}>
            <Brain size={16} color={palette.accentAIText} />
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {i18n.t("vita.memoryTitle")} ({memories.length})
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {memories.length > 0
                  ? memories
                      .slice(0, 2)
                      .map((mem) => mem.memory_value)
                      .join(" · ")
                  : i18n.t("vita.memoryEmpty")}
              </Text>
            </View>
          </View>
          <ChevronRight size={18} color={palette.textMuted} />
        </VitalSurface>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.md },
  footerStack: { gap: SPACING.sm },
  shortcutWrap: { minHeight: 44 },
  memoryShortcut: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  memoryLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: SPACING.sm },
});
