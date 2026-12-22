import React, { useState } from "react";
import {
  ActivityIndicator,
  type StyleProp,
  StyleSheet,
  Switch,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { getSwitchColors } from "@/src/components/ui/SettingsRow";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface ToggleProps {
  readonly label: string;
  readonly subtitle?: string;
  readonly value: boolean;
  readonly onValueChange: (nextValue: boolean) => void;
  readonly activeColor?: string;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: boolean | string;
  readonly focused?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function Toggle({
  label,
  subtitle,
  value,
  onValueChange,
  activeColor,
  disabled = false,
  loading = false,
  error = false,
  focused = false,
  accessibilityLabel,
  testID,
  style,
}: ToggleProps) {
  const { palette } = useTheme();
  const [internalFocused, setInternalFocused] = useState(false);

  const isBlocked = disabled || loading;
  const hasError = Boolean(error);
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const isFocused = focused || internalFocused;
  const switchColors = getSwitchColors(palette, activeColor);

  return (
    <View style={[styles.outer, style]}>
      <View
        style={[
          styles.row,
          {
            borderColor: isFocused
              ? palette.accentCyan
              : hasError
                ? palette.error
                : palette.borderSubtle,
            borderWidth: isFocused || hasError ? 1.5 : 1,
            backgroundColor: hasError ? palette.errorSoft : palette.surface,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        <View style={styles.textWrap}>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{label}</Text>
          {subtitle ? (
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{subtitle}</Text>
          ) : null}
        </View>

        <View style={styles.switchSlot}>
          {loading ? (
            <ActivityIndicator size="small" color={activeColor ?? palette.accentLimeText} />
          ) : (
            <Switch
              testID={testID}
              value={value}
              disabled={isBlocked}
              accessibilityLabel={accessibilityLabel ?? label}
              onFocus={() => setInternalFocused(true)}
              onBlur={() => setInternalFocused(false)}
              onValueChange={(next) => {
                if (isBlocked) return;
                triggerHaptic("light");
                onValueChange(next);
              }}
              trackColor={switchColors.trackColor}
              thumbColor={switchColors.thumbColor}
              ios_backgroundColor={switchColors.ios_backgroundColor}
            />
          )}
        </View>
      </View>

      {errorMessage ? (
        <Text accessibilityLiveRegion="polite" style={[TYPE.caption, { color: palette.errorText }]}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    gap: SPACING.xs,
  },
  row: {
    minHeight: 54,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.md,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  switchSlot: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
