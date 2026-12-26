import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachActionPreview } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface VitaPreviewEditSheetProps {
  readonly visible: boolean;
  readonly preview: CoachActionPreview;
  readonly onClose: () => void;
  readonly onSave: (nextPayload: Record<string, unknown>, nextTitle: string) => void;
}

export function VitaPreviewEditSheet({
  visible,
  preview,
  onClose,
  onSave,
}: VitaPreviewEditSheetProps) {
  const { palette } = useTheme();
  const p = preview.payload;
  const rawKcal = p.calorie_target_kcal ?? p.target;
  const rawTime = p.scheduled_time ?? p.time;

  const [titleDraft, setTitleDraft] = useState(
    typeof p.title === "string" ? p.title : preview.title
  );
  const [kcalDraft, setKcalDraft] = useState(
    typeof rawKcal === "number" ? String(rawKcal) : ""
  );
  const [proteinDraft, setProteinDraft] = useState(
    typeof p.protein_g === "number" ? String(p.protein_g) : ""
  );
  const [timeDraft, setTimeDraft] = useState(
    typeof rawTime === "string" ? rawTime : ""
  );
  const [memoryDraft, setMemoryDraft] = useState(
    typeof p.memory_value === "string" ? p.memory_value : ""
  );
  const [editError, setEditError] = useState<string | null>(null);

  const hasKcal = typeof rawKcal === "number";
  const hasProtein = typeof p.protein_g === "number";
  const hasTime = typeof rawTime === "string";
  const hasMemory = typeof p.memory_value === "string";

  function handleSave(): void {
    const nextTitle = titleDraft.trim() || preview.title;
    const nextPayload: Record<string, unknown> = { ...p };
    if (typeof nextPayload.title === "string") nextPayload.title = nextTitle;
    if (hasKcal) {
      const parsed = Number(kcalDraft.trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setEditError("Enter a valid positive calorie target.");
        return;
      }
      if (typeof nextPayload.target === "number") nextPayload.target = Math.round(parsed);
      else nextPayload.calorie_target_kcal = Math.round(parsed);
    }
    if (hasProtein) {
      const parsed = Number(proteinDraft.trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setEditError("Enter a valid positive protein target.");
        return;
      }
      nextPayload.protein_g = Math.round(parsed);
    }
    if (hasTime) {
      const cleanTime = timeDraft.trim();
      if (!/^\d{2}:\d{2}$/.test(cleanTime)) {
        setEditError("Use HH:MM 24-hour format.");
        return;
      }
      if (typeof nextPayload.time === "string") nextPayload.time = cleanTime;
      else nextPayload.scheduled_time = cleanTime;
    }
    if (hasMemory) {
      const cleanMem = memoryDraft.trim();
      if (cleanMem.length < 2) {
        setEditError("Memory note must be at least 2 characters.");
        return;
      }
      nextPayload.memory_value = cleanMem;
    }
    onSave(nextPayload, nextTitle);
    onClose();
  }

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title="Edit Action Preview"
      subtitle="Adjust details before confirming."
    >
      <VitalInput
        label="Title"
        testID="vita-edit-title-input"
        value={titleDraft}
        onChangeText={setTitleDraft}
      />
      {hasKcal ? (
        <VitalInput
          label="Target Calories (kcal)"
          testID="vita-edit-target-input"
          keyboardType="numeric"
          value={kcalDraft}
          onChangeText={setKcalDraft}
        />
      ) : null}
      {hasProtein ? (
        <VitalInput
          label="Protein Target (g)"
          testID="vita-edit-protein-input"
          keyboardType="numeric"
          value={proteinDraft}
          onChangeText={setProteinDraft}
        />
      ) : null}
      {hasTime ? (
        <VitalInput
          label="Scheduled Time (HH:MM)"
          testID="vita-edit-time-input"
          value={timeDraft}
          onChangeText={setTimeDraft}
        />
      ) : null}
      {hasMemory ? (
        <VitalInput
          label="Memory Note"
          testID="vita-edit-memory-input"
          value={memoryDraft}
          onChangeText={setMemoryDraft}
        />
      ) : null}
      {editError ? <Text style={[TYPE.caption, { color: palette.errorText }]}>{editError}</Text> : null}
      <View style={styles.actionsRow}>
        <VitalButton
          compact
          variant="ai"
          testID="vita-edit-save-btn"
          label={i18n.t("common.save")}
          onPress={handleSave}
        />
        <VitalButton compact variant="ghost" label={i18n.t("common.cancel")} onPress={onClose} />
      </View>
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs + 2, marginTop: SPACING.xs },
});
