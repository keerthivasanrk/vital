import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Activity, BookOpen, Watch } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { getAuraDomainTokens, RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface TrainQuickLinksBarProps {
  readonly onOpenLibrary: () => void;
  readonly onOpenRunCycle: () => void;
  readonly onOpenSensors: () => void;
}

export function TrainQuickLinksBar({
  onOpenLibrary,
  onOpenRunCycle,
  onOpenSensors,
}: TrainQuickLinksBarProps) {
  const { palette } = useTheme();
  const trainTokens = getAuraDomainTokens(palette.mode, "train");

  const links = [
    {
      testID: "train-link-library",
      label: i18n.t("train.exerciseLibrary"),
      icon: <BookOpen size={16} color={trainTokens.accent} />,
      onPress: onOpenLibrary,
    },
    {
      testID: "train-link-run-cycle",
      label: i18n.t("train.logRunCycle"),
      icon: <Activity size={16} color={palette.accentCyan} />,
      onPress: onOpenRunCycle,
    },
    {
      testID: "train-link-sensors",
      label: i18n.t("train.wearableFormLens"),
      icon: <Watch size={16} color={palette.accentAIText} />,
      onPress: onOpenSensors,
    },
  ] as const;

  return (
    <View style={styles.wrap}>
      {links.map((item) => (
        <Pressable
          key={item.testID}
          testID={item.testID}
          onPress={item.onPress}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          style={({ pressed }) => [
            styles.pill,
            {
              backgroundColor: palette.surface,
              borderColor: palette.borderSubtle,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          {item.icon}
          <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "700" }]}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  pill: {
    minHeight: 44,
    minWidth: 44,
    flexGrow: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.md,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.xs + 2,
  },
});
