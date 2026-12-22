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
import { Skeleton } from "@/src/components/ui/Skeleton";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import { triggerHaptic } from "@/src/lib/haptics";
import {
  type AuraDomain,
  getAuraDomainTokens,
  getAuraElevation,
  RADII,
  SPACING,
  TABULAR_NUMS,
  TYPE,
} from "@/src/theme/tokens";

export interface StatTileProps {
  readonly label: string;
  readonly value: string | number;
  readonly unit?: string;
  readonly delta?: string;
  readonly domain?: AuraDomain;
  readonly icon?: React.ReactNode;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly focused?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function StatTile({
  label,
  value,
  unit,
  delta,
  domain,
  icon,
  onPress,
  disabled = false,
  loading = false,
  error,
  focused = false,
  accessibilityLabel,
  testID,
  style,
}: StatTileProps) {
  const { palette } = useTheme();
  const [internalFocused, setInternalFocused] = useState(false);

  const elevation = getAuraElevation(palette.mode, "card");
  const domainTokens = domain ? getAuraDomainTokens(palette.mode, domain) : null;
  const isBlocked = disabled || loading;
  const isFocused = focused || internalFocused;
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const hasError = errorMessage !== null;

  const formattedValue = typeof value === "number" ? formatNumber(value) : value;
  const accentColor = domainTokens ? domainTokens.accent : palette.accentLimeText;
  const backgroundColor = hasError ? palette.errorSoft : palette.surface;
  const borderColor = isFocused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : elevation.borderColor;
  const borderWidth = isFocused || hasError ? 1.5 : elevation.borderWidth ?? 1;

  const body = (
    <View style={styles.content}>
      {domainTokens && !hasError ? (
        <View style={[styles.domainDotStrip, { backgroundColor: domainTokens.accent }]} />
      ) : null}

      <View style={styles.headerRow}>
        <Text style={[TYPE.caption, styles.label, { color: palette.textSecondary }]}>
          {label}
        </Text>
        <View style={styles.iconSlot}>
          {loading ? <ActivityIndicator size="small" color={accentColor} /> : icon}
        </View>
      </View>

      {loading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton variant="text" width="65%" height={22} />
        </View>
      ) : (
        <View style={styles.valueRow}>
          <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formattedValue}
          </Text>
          {unit ? (
            <Text style={[TYPE.caption, styles.unitText, { color: palette.textSecondary }]}>
              {unit}
            </Text>
          ) : null}
        </View>
      )}

      {delta && !loading ? (
        <Text style={[TYPE.caption, TABULAR_NUMS, styles.deltaText, { color: accentColor }]}>
          {delta}
        </Text>
      ) : null}

      {errorMessage ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[TYPE.caption, { color: palette.errorText }]}
        >
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );

  const shellStyle: StyleProp<ViewStyle> = [
    elevation,
    styles.tile,
    {
      backgroundColor,
      borderColor,
      borderWidth,
      opacity: disabled ? 0.48 : 1,
    },
    style,
  ];

  const defaultA11yLabel = [label, formattedValue, unit, delta].filter(Boolean).join(" ");

  if (!onPress) {
    return (
      <View
        testID={testID}
        accessible
        accessibilityLabel={accessibilityLabel ?? defaultA11yLabel}
        accessibilityState={{ disabled, busy: loading }}
        style={shellStyle}
      >
        {body}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      disabled={isBlocked}
      onPress={() => {
        if (isBlocked) return;
        triggerHaptic("light");
        onPress();
      }}
      onFocus={() => setInternalFocused(true)}
      onBlur={() => setInternalFocused(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? defaultA11yLabel}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={({ pressed }) => [
        shellStyle,
        pressed && !isBlocked
          ? { opacity: 0.86, backgroundColor: palette.surfaceElevated }
          : undefined,
      ]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    minWidth: 44,
    minHeight: 64,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    overflow: "hidden",
  },
  content: {
    gap: SPACING.xs,
    position: "relative",
  },
  domainDotStrip: {
    width: 24,
    height: 3,
    borderRadius: RADII.pill,
  },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.xs,
  },
  label: {
    flexShrink: 1,
    fontWeight: "600",
  },
  iconSlot: {
    minHeight: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  skeletonWrap: {
    paddingVertical: 2,
  },
  valueRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: SPACING.xs,
  },
  unitText: {
    fontWeight: "500",
  },
  deltaText: {
    fontWeight: "600",
  },
});
