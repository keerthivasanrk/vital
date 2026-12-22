import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import {
  type AuraDomain,
  getAuraDomainTokens,
  RADII,
  SPACING,
  TYPE,
} from "@/src/theme/tokens";

export interface ChipProps {
  readonly label: string;
  readonly selected?: boolean;
  readonly domain?: AuraDomain;
  readonly icon?: React.ReactNode;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: boolean | string;
  readonly focused?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function Chip({
  label,
  selected = false,
  domain,
  icon,
  onPress,
  disabled = false,
  loading = false,
  error = false,
  focused = false,
  accessibilityLabel,
  testID,
  style,
}: ChipProps) {
  const { palette } = useTheme();
  const [internalFocused, setInternalFocused] = useState(false);

  const isBlocked = disabled || loading;
  const hasError = Boolean(error);
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const isFocused = focused || internalFocused;

  const domainTokens = domain ? getAuraDomainTokens(palette.mode, domain) : null;
  const selectedBg = domainTokens ? domainTokens.soft : palette.accentLimeSoft;
  const selectedBorder = domainTokens ? domainTokens.accent : palette.accentLimeText;

  const backgroundColor = hasError
    ? palette.errorSoft
    : selected
      ? selectedBg
      : palette.surfaceElevated;

  const borderColor = isFocused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : selected
        ? selectedBorder
        : palette.borderSubtle;

  const labelColor = palette.textPrimary;

  const chipNode = (
    <Pressable
      testID={testID}
      disabled={isBlocked || !onPress}
      onPress={() => {
        if (isBlocked || !onPress) return;
        triggerHaptic("selection");
        onPress();
      }}
      onFocus={() => setInternalFocused(true)}
      onBlur={() => setInternalFocused(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{
        selected,
        disabled: isBlocked,
        busy: loading,
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor,
          borderColor,
          borderWidth: isFocused || hasError || selected ? 1.5 : 1,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={selected ? selectedBorder : palette.textPrimary} />
      ) : (
        icon
      )}
      <Text
        maxFontSizeMultiplier={2.2}
        style={[
          TYPE.callout,
          styles.label,
          {
            color: labelColor,
            fontWeight: selected ? "700" : "500",
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );

  if (!errorMessage) {
    return chipNode;
  }

  return (
    <View style={styles.wrap}>
      {chipNode}
      <Text accessibilityLiveRegion="polite" style={[TYPE.caption, { color: palette.errorText }]}>
        {errorMessage}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: SPACING.xs,
  },
  chip: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.xs + 2,
    alignSelf: "flex-start",
  },
  label: {
    flexShrink: 1,
    textAlign: "center",
  },
});
