import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { SecondaryButton } from "@/src/components/ui/Button";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import type { TargetMode } from "@/src/lib/api";
import { formatTargetMode } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface FuelTargetsSheetProps {
  readonly visible: boolean;
  readonly targetMode: TargetMode;
  readonly noNumbersMode: boolean;
  readonly conservativeMode: boolean;
  readonly customKcal: string;
  readonly onChangeCustomKcal: (val: string) => void;
  readonly customProtein: string;
  readonly onChangeCustomProtein: (val: string) => void;
  readonly saving: boolean;
  readonly onSaveCustom: () => void;
  readonly onResetRecommended: () => void;
  readonly onClose: () => void;
}

export function FuelTargetsSheet(props: FuelTargetsSheetProps) {
  const { palette } = useTheme();

  return (
    <VitalBottomSheet
      visible={props.visible}
      onClose={props.onClose}
      title="Daily Fuel Targets"
      subtitle="Deterministic safety floors prevent unsafe deficits"
    >
      <View style={styles.modeRow}>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>Current Mode:</Text>
        <Badge
          testID="target-mode-badge"
          tone={props.targetMode === "custom" ? "cyan" : "lime"}
          label={formatTargetMode(props.targetMode)}
        />
      </View>

      {props.conservativeMode ? (
        <Banner
          tone="safety"
          message="Conservative Mode protects your baseline: calorie deficits stay paused or gently bounded."
        />
      ) : null}

      {props.noNumbersMode ? (
        <View style={{ gap: SPACING.md }}>
          <Banner
            tone="info"
            title={i18n.t("onboarding.noNumbersTitle")}
            message="Exact calorie and weight target numbers are hidden. Focus on steady meals, balanced protein, and comfortable nourishment."
          />
          <SecondaryButton
            testID="reset-targets-btn"
            label={i18n.t("fuel.resetToRecommended")}
            loading={props.saving}
            onPress={props.onResetRecommended}
          />
        </View>
      ) : (
        <View style={{ gap: SPACING.md }}>
          <VitalInput
            testID="custom-kcal-input"
            label="Daily Calories (kcal)"
            value={props.customKcal}
            onChangeText={props.onChangeCustomKcal}
            keyboardType="numeric"
          />
          <VitalInput
            testID="custom-protein-input"
            label="Protein Target (g)"
            value={props.customProtein}
            onChangeText={props.onChangeCustomProtein}
            keyboardType="numeric"
          />
          <VitalButton
            testID="save-custom-targets-btn"
            label="Customize & Save"
            loading={props.saving}
            onPress={props.onSaveCustom}
          />
          <SecondaryButton
            testID="reset-targets-btn"
            label={i18n.t("fuel.resetToRecommended")}
            loading={props.saving}
            onPress={props.onResetRecommended}
          />
        </View>
      )}
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  modeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
  },
});
