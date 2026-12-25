import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const ISSUE_TYPES = [
  { id: "macro_mismatch", label: "Macros / Calories" },
  { id: "serving_weight", label: "Serving / Weight" },
  { id: "dietary_tag", label: "Dietary / Jain Tag" },
  { id: "other", label: "Other" },
] as const;

interface FuelFoodErrorSheetProps {
  readonly visible: boolean;
  readonly foodName: string | null;
  readonly submitting: boolean;
  readonly onSubmit: (issueType: string, description: string) => void;
  readonly onClose: () => void;
}

export function FuelFoodErrorSheet({
  visible,
  foodName,
  submitting,
  onSubmit,
  onClose,
}: FuelFoodErrorSheetProps) {
  const { palette } = useTheme();
  const [issueType, setIssueType] = useState<string>("macro_mismatch");
  const [description, setDescription] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSend(): void {
    const clean = description.trim();
    if (clean.length < 3) {
      setLocalError("Please describe what needs correction (at least 3 characters).");
      return;
    }
    setLocalError(null);
    onSubmit(issueType, clean);
    setDescription("");
  }

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={() => {
        setLocalError(null);
        onClose();
      }}
      title={i18n.t("fuel.reportErrorTitle")}
      subtitle={foodName ?? "Catalog Entry"}
    >
      <View style={styles.chipRow}>
        {ISSUE_TYPES.map((t) => {
          const active = issueType === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setIssueType(t.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Issue type ${t.label}`}
              style={[
                styles.chipPill,
                { backgroundColor: active ? palette.accentAI : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? "#0A1017" : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <VitalInput
        testID="food-error-description-input"
        label="What looks inaccurate?"
        placeholder="e.g. Protein per 100g should be ~18 g instead of 8 g"
        value={description}
        onChangeText={setDescription}
        error={localError}
        multiline
      />

      <VitalButton
        testID="food-error-submit-btn"
        label={i18n.t("fuel.reportErrorSubmit")}
        loading={submitting}
        onPress={handleSend}
      />
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  chipPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
