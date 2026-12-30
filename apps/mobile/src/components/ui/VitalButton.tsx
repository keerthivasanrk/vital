import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, ViewStyle } from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

type Variant = "primary" | "secondary" | "ai" | "ghost" | "danger";

interface VitalButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  compact?: boolean;
  testID?: string;
}

export function VitalButton({
  label,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  icon,
  style,
  compact = false,
  testID,
}: VitalButtonProps) {
  const { palette } = useTheme();

  const bgMap: Record<Variant, string> = {
    primary: palette.accentLime,
    secondary: palette.surfaceElevated,
    ai: palette.accentAI,
    ghost: "transparent",
    danger: palette.error,
  };

  const modeAdaptiveInk = palette.mode === "dark" ? "#0A1017" : "#FFFFFF";

  const inkMap: Record<Variant, string> = {
    primary: palette.accentLimeInk,
    secondary: palette.textPrimary,
    ai: modeAdaptiveInk,
    ghost: palette.textPrimary,
    danger: modeAdaptiveInk,
  };

  return (
    <Pressable
      testID={testID}
      onPress={() => {
        if (disabled || loading) return;
        triggerHaptic("light");
        onPress();
      }}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: compact ? 44 : 48,
          paddingHorizontal: compact ? SPACING.md : SPACING.xl,
          backgroundColor: bgMap[variant],
          borderColor: variant === "ghost" ? palette.borderSubtle : "transparent",
          borderWidth: variant === "ghost" ? 1 : 0,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={inkMap[variant]} size="small" />
      ) : (
        <>
          {icon}
          <Text style={[TYPE.bodyStrong, styles.label, { color: inkMap[variant], fontSize: compact ? 14 : 15 }]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADII.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: SPACING.xs,
    gap: 8,
  },
  label: {
    flexShrink: 1,
    textAlign: "center",
  },
});
