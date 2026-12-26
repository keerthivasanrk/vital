import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Check, Pencil, RotateCcw, X } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { VitaPreviewEditSheet } from "@/src/components/vita/VitaPreviewEditSheet";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachActionPreview } from "@/src/lib/api";
import { formatPreviewStatus } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface VitaActionPreviewCardProps {
  readonly preview: CoachActionPreview;
  readonly busy?: boolean;
  readonly cancelled?: boolean;
  readonly onConfirm: (preview: CoachActionPreview) => void;
  readonly onEdit: (previewId: string, nextPayload: Record<string, unknown>, nextTitle: string) => void;
  readonly onCancel: (previewId: string) => void;
  readonly onUndo: (previewId: string) => void;
}

function summarizePayload(payload: Readonly<Record<string, unknown>>): string[] {
  const lines: string[] = [];
  const kcal = payload.calorie_target_kcal ?? payload.target;
  if (typeof kcal === "number") lines.push(`Target: ${kcal} kcal`);
  if (typeof payload.protein_g === "number") lines.push(`Protein: ${payload.protein_g} g`);
  const water = payload.hydration_ml ?? payload.amount_ml;
  if (typeof water === "number") lines.push(`Hydration: ${water} ml`);
  const timeVal = payload.scheduled_time ?? payload.time;
  if (typeof timeVal === "string" && timeVal) lines.push(`Time: ${timeVal}`);
  if (typeof payload.duration_days === "number") lines.push(`Duration: ${payload.duration_days} days`);
  if (typeof payload.memory_value === "string" && payload.memory_value) {
    lines.push(`Memory: ${payload.memory_value}`);
  }
  return lines;
}

export function VitaActionPreviewCard({
  preview,
  busy = false,
  cancelled = false,
  onConfirm,
  onEdit,
  onCancel,
  onUndo,
}: VitaActionPreviewCardProps) {
  const { palette } = useTheme();
  const [editOpen, setEditOpen] = useState(false);

  const isPending = preview.status === "pending" && !cancelled;
  const isCommitted = preview.status === "committed";
  const isUndone = preview.status === "undone";
  const statusTone = isCommitted ? "success" : isUndone || cancelled ? "neutral" : "ai";
  const statusText = cancelled ? "Cancelled" : formatPreviewStatus(preview.status);
  const payloadLines = summarizePayload(preview.payload);
  const aiInk = palette.mode === "dark" ? "#0A1017" : "#FFFFFF";

  return (
    <VitalSurface elevated testID={`vita-preview-card-${preview.id}`} style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={[TYPE.caption, { color: palette.accentAIText, fontWeight: "700" }]}>
          ACTION PREVIEW
        </Text>
        <Badge testID={`vita-preview-status-${preview.id}`} tone={statusTone} label={statusText} />
      </View>

      <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{preview.title}</Text>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{preview.summary}</Text>

      {payloadLines.map((line) => (
        <Text key={line} style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "600" }]}>
          • {line}
        </Text>
      ))}

      {isPending ? (
        <View style={styles.actionsRow}>
          <VitalButton
            compact
            variant="ai"
            loading={busy}
            testID={`vita-preview-confirm-${preview.id}`}
            label={i18n.t("vita.confirmApply")}
            icon={<Check size={15} color={aiInk} />}
            onPress={() => onConfirm(preview)}
          />
          <VitalButton
            compact
            variant="secondary"
            disabled={busy}
            testID={`vita-preview-edit-${preview.id}`}
            label={i18n.t("vita.editAction")}
            icon={<Pencil size={14} color={palette.textPrimary} />}
            onPress={() => setEditOpen(true)}
          />
          <VitalButton
            compact
            variant="ghost"
            disabled={busy}
            testID={`vita-preview-cancel-${preview.id}`}
            label={i18n.t("vita.cancelAction")}
            icon={<X size={14} color={palette.textPrimary} />}
            onPress={() => onCancel(preview.id)}
          />
        </View>
      ) : isCommitted && preview.can_undo ? (
        <View style={styles.actionsRow}>
          <VitalButton
            compact
            variant="secondary"
            loading={busy}
            testID={`vita-preview-undo-${preview.id}`}
            label="Undo"
            icon={<RotateCcw size={14} color={palette.textPrimary} />}
            onPress={() => onUndo(preview.id)}
          />
        </View>
      ) : null}

      {editOpen ? (
        <VitaPreviewEditSheet
          visible
          preview={preview}
          onClose={() => setEditOpen(false)}
          onSave={(nextPayload, nextTitle) => onEdit(preview.id, nextPayload, nextTitle)}
        />
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADII.md, gap: SPACING.xs + 2 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs + 2, marginTop: SPACING.xs },
});
