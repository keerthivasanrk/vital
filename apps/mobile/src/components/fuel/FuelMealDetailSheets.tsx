import React, { useState } from "react";
import { Text, View } from "react-native";
import { SecondaryButton } from "@/src/components/ui/Button";
import { VitalModal } from "@/src/components/ui/Modal";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface SaveAsRecipeSheetProps {
  readonly visible: boolean;
  readonly defaultName: string;
  readonly defaultServings: number;
  readonly saving: boolean;
  readonly onSave: (name: string, servings: number) => void;
  readonly onClose: () => void;
}

export function SaveAsRecipeSheet({
  visible,
  defaultName,
  defaultServings,
  saving,
  onSave,
  onClose,
}: SaveAsRecipeSheetProps) {
  const [name, setName] = useState(defaultName);
  const [servings, setServings] = useState(String(defaultServings || 1));

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={i18n.t("fuel.saveAsRecipe")}
      subtitle="Reuse this meal combination in future logs and planning"
    >
      <VitalInput
        testID="save-recipe-name-input"
        label={i18n.t("fuel.recipeNameLabel")}
        value={name}
        onChangeText={setName}
      />
      <VitalInput
        testID="save-recipe-servings-input"
        label={i18n.t("fuel.recipeServingsLabel")}
        value={servings}
        onChangeText={setServings}
        keyboardType="numeric"
      />
      <VitalButton
        testID="save-recipe-submit-btn"
        label={i18n.t("fuel.saveAsRecipe")}
        loading={saving}
        onPress={() => onSave(name.trim() || defaultName, Math.max(1, parseFloat(servings) || 1))}
      />
    </VitalBottomSheet>
  );
}

interface DeleteMealConfirmModalProps {
  readonly visible: boolean;
  readonly deleting: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function DeleteMealConfirmModal({
  visible,
  deleting,
  onConfirm,
  onCancel,
}: DeleteMealConfirmModalProps) {
  const { palette } = useTheme();

  return (
    <VitalModal
      visible={visible}
      onClose={onCancel}
      title={i18n.t("fuel.deleteMeal")}
      subtitle="This removes the logged meal and updates today's summary."
      footer={
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm }}>
          <SecondaryButton label={i18n.t("common.cancel")} onPress={onCancel} />
          <VitalButton
            testID="confirm-delete-meal-btn"
            label={i18n.t("fuel.deleteMeal")}
            variant="danger"
            loading={deleting}
            onPress={onConfirm}
          />
        </View>
      }
    >
      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
        You can log or copy meals again anytime.
      </Text>
    </VitalModal>
  );
}
