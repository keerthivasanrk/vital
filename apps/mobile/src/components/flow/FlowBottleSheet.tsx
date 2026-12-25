import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Trash } from "lucide-react-native";
import { CORE_BEVERAGE_ORDER } from "@/src/components/flow/flowDefaults";
import { Chip } from "@/src/components/ui/Chip";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import type {
  HydrationBeverageType,
  HydrationPresetItem,
  HydrationPresetUpsertInput,
} from "@/src/lib/api";
import { formatBeverageType } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface FlowBottleSheetProps {
  readonly visible: boolean;
  readonly editingPreset: HydrationPresetItem | null;
  readonly defaultBeverage: HydrationBeverageType;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onSavePreset: (payload: HydrationPresetUpsertInput) => void;
  readonly onDeletePreset: (presetId: string) => void;
  readonly onLogCustomMl: (ml: number, beverage: HydrationBeverageType) => void;
}

function BottleSheetBody({
  editingPreset,
  defaultBeverage,
  busy,
  onClose,
  onSavePreset,
  onDeletePreset,
  onLogCustomMl,
}: Omit<FlowBottleSheetProps, "visible">) {
  const { palette } = useTheme();
  const [label, setLabel] = useState(editingPreset?.label ?? "");
  const [volumeText, setVolumeText] = useState(
    editingPreset ? String(editingPreset.volume_ml) : "500"
  );
  const [customMlText, setCustomMlText] = useState("350");
  const [beverage, setBeverage] = useState<HydrationBeverageType>(
    editingPreset ? (editingPreset.beverage_type as HydrationBeverageType) || "water" : defaultBeverage
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleSave(): void {
    const cleanLabel = label.trim();
    const vol = parseInt(volumeText, 10);
    if (!cleanLabel) {
      setValidationError("Enter a bottle name (e.g. Copper Flask).");
      return;
    }
    if (!Number.isFinite(vol) || vol < 25 || vol > 3000) {
      setValidationError("Volume must be between 25 and 3000 mL.");
      return;
    }
    setValidationError(null);
    onSavePreset({
      ...(editingPreset?.is_custom ? { id: editingPreset.id } : {}),
      label: cleanLabel,
      volume_ml: vol,
      beverage_type: beverage,
      is_default: editingPreset?.is_default ?? false,
    });
  }

  function handleCustomLog(): void {
    const vol = parseInt(customMlText, 10);
    if (!Number.isFinite(vol) || vol < 50 || vol > 3000) {
      setValidationError("Custom drink volume must be between 50 and 3000 mL.");
      return;
    }
    setValidationError(null);
    onLogCustomMl(vol, beverage);
    onClose();
  }

  return (
    <>
      {validationError ? (
        <Text accessibilityRole="alert" style={[TYPE.caption, { color: palette.errorText }]}>
          {validationError}
        </Text>
      ) : null}

      <VitalInput
        testID="bottle-label-input"
        label={i18n.t("flow.bottleName")}
        placeholder="e.g. Copper Flask"
        value={label}
        onChangeText={setLabel}
      />

      <VitalInput
        testID="bottle-volume-input"
        label={i18n.t("flow.bottleVolume")}
        keyboardType="numeric"
        value={volumeText}
        onChangeText={setVolumeText}
      />

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>Default Beverage</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {CORE_BEVERAGE_ORDER.map((bevKey) => (
          <Chip
            key={bevKey}
            domain="flow"
            selected={beverage === bevKey}
            label={formatBeverageType(bevKey)}
            onPress={() => setBeverage(bevKey)}
          />
        ))}
      </ScrollView>

      <VitalButton
        testID="save-bottle-btn"
        label={editingPreset ? "Update Bottle" : "Save Bottle Preset"}
        loading={busy}
        onPress={handleSave}
      />

      {editingPreset?.is_custom ? (
        <VitalButton
          testID="delete-bottle-btn"
          label="Delete Bottle"
          variant="danger"
          disabled={busy}
          icon={<Trash size={16} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
          onPress={() => onDeletePreset(editingPreset.id)}
        />
      ) : null}

      <View style={[styles.divider, { borderTopColor: palette.divider }]}>
        <VitalInput
          testID="custom-volume-input"
          label={i18n.t("flow.customVolume")}
          keyboardType="numeric"
          value={customMlText}
          onChangeText={setCustomMlText}
        />
        <VitalButton
          testID="log-custom-volume-btn"
          label={i18n.t("flow.logCustom")}
          variant="secondary"
          disabled={busy}
          onPress={handleCustomLog}
        />
      </View>
    </>
  );
}

export function FlowBottleSheet(props: FlowBottleSheetProps) {
  const { visible, editingPreset, defaultBeverage, onClose, ...rest } = props;
  const resetKey = `${visible ? "open" : "closed"}-${editingPreset?.id ?? "new"}-${defaultBeverage}`;

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={editingPreset ? i18n.t("flow.editBottle") : i18n.t("flow.addBottle")}
      subtitle="Save your bottle once or log any custom mL amount in 2 taps."
    >
      <BottleSheetBody
        key={resetKey}
        editingPreset={editingPreset}
        defaultBeverage={defaultBeverage}
        onClose={onClose}
        {...rest}
      />
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: SPACING.sm },
  divider: { borderTopWidth: 1, paddingTop: SPACING.md, marginTop: SPACING.xs, gap: SPACING.md },
});
