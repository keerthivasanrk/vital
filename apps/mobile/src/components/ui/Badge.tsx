import React from "react";
import {
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE, type VitalPalette } from "@/src/theme/tokens";

export type BadgeTone =
  | "lime"
  | "cyan"
  | "ai"
  | "info"
  | "success"
  | "warning"
  | "error"
  | "neutral";

export interface BadgeProps {
  readonly label: string;
  readonly tone?: BadgeTone;
  readonly icon?: React.ReactNode;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

interface BadgeColors {
  readonly background: string;
  readonly border: string;
  readonly text: string;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled badge tone: ${String(value)}`);
}

function resolveBadgeColors(tone: BadgeTone, palette: VitalPalette): BadgeColors {
  const isDark = palette.mode === "dark";
  switch (tone) {
    case "lime":
      return {
        background: palette.accentLimeSoft,
        border: isDark ? "rgba(184, 243, 107, 0.36)" : "rgba(63, 98, 18, 0.32)",
        text: palette.accentLimeText,
      };
    case "cyan":
      return {
        background: palette.accentCyanSoft,
        border: isDark ? "rgba(125, 203, 255, 0.36)" : "rgba(3, 105, 161, 0.32)",
        text: isDark ? palette.accentCyan : palette.info,
      };
    case "ai":
      return {
        background: palette.accentAISoft,
        border: isDark ? "rgba(169, 154, 255, 0.38)" : "rgba(109, 90, 230, 0.32)",
        text: palette.accentAIText,
      };
    case "info":
      return {
        background: palette.infoSoft,
        border: isDark ? "rgba(56, 189, 248, 0.36)" : "rgba(3, 105, 161, 0.32)",
        text: isDark ? "#7DD3FC" : palette.info,
      };
    case "success":
      return {
        background: palette.successSoft,
        border: isDark ? "rgba(74, 222, 128, 0.36)" : "rgba(21, 128, 61, 0.32)",
        text: palette.successText,
      };
    case "warning":
      return {
        background: palette.warningSoft,
        border: isDark ? "rgba(251, 191, 36, 0.42)" : "rgba(146, 64, 14, 0.32)",
        text: isDark ? "#FDE68A" : "#92400E",
      };
    case "error":
      return {
        background: palette.errorSoft,
        border: isDark ? "rgba(248, 113, 113, 0.42)" : "rgba(185, 28, 28, 0.32)",
        text: isDark ? "#FECACA" : palette.errorText,
      };
    case "neutral":
      return {
        background: palette.surfaceElevated,
        border: palette.borderSubtle,
        text: palette.textSecondary,
      };
    default:
      return assertNever(tone);
  }
}

export function Badge({
  label,
  tone = "neutral",
  icon,
  accessibilityLabel,
  testID,
  style,
}: BadgeProps) {
  const { palette } = useTheme();
  const colors = resolveBadgeColors(tone, palette);

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? label}
      style={[
        styles.pill,
        {
          backgroundColor: colors.background,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {icon}
      <Text
        maxFontSizeMultiplier={2.2}
        style={[TYPE.caption, styles.label, { color: colors.text }]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs + 2,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 1,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  label: {
    fontWeight: "700",
    flexShrink: 1,
  },
});
