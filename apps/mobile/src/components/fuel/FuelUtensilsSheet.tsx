import React from "react";
import { Text, View } from "react-native";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import { formatFoodUnit } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

const UTENSIL_KEYS = ["small_katori", "medium_bowl", "large_bowl", "cup"] as const;

interface FuelUtensilsSheetProps {
  readonly visible: boolean;
  readonly drafts: Readonly<Record<string, string>>;
  readonly onChangeDraft: (key: string, val: string) => void;
  readonly saving: boolean;
  readonly onSave: () => void;
  readonly onClose: () => void;
}

export function FuelUtensilsSheet({
  visible,
  drafts,
  onChangeDraft,
  saving,
  onSave,
  onClose,
}: FuelUtensilsSheetProps) {
  const { palette } = useTheme();

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={i18n.t("fuel.myBowlsTitle")}
      subtitle="Calibrate ml volumes for your household bowls and cups"
    >
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        Meal Builder converts utensil servings to grams using FAO/INFOODS v2.0 food densities.
      </Text>
      <View style={{ gap: SPACING.sm }}>
        {UTENSIL_KEYS.map((key) => (
          <VitalInput
            key={key}
            testID={`utensil-input-${key}`}
            label={`${formatFoodUnit(key)} volume (ml)`}
            value={drafts[key] ?? ""}
            onChangeText={(val) => onChangeDraft(key, val)}
            keyboardType="numeric"
          />
        ))}
      </View>
      <VitalButton
        testID="save-utensils-btn"
        label="Save My Bowls"
        loading={saving}
        onPress={onSave}
      />
    </VitalBottomSheet>
  );
}
