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
import { ChevronRight } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface ListRowProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly leading?: React.ReactNode;
  readonly trailing?: React.ReactNode;
  readonly trailingText?: string;
  readonly showChevron?: boolean;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly focused?: boolean;
  readonly divider?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  trailingText,
  showChevron = false,
  onPress,
  disabled = false,
  loading = false,
  error,
  focused = false,
  divider = false,
  accessibilityLabel,
  testID,
  style,
}: ListRowProps) {
  const { palette } = useTheme();
  const [internalFocused, setInternalFocused] = useState(false);

  const isBlocked = disabled || loading;
  const isFocused = focused || internalFocused;
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const hasError = errorMessage !== null;

  const borderColor = isFocused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : "transparent";
  const backgroundColor = hasError ? palette.errorSoft : "transparent";

  const defaultLabel = [title, subtitle, trailingText].filter(Boolean).join(", ");

  const rowContent = (
    <View style={styles.rowInner}>
      {leading ? <View style={styles.leadingSlot}>{leading}</View> : null}

      <View style={styles.textWrap}>
        <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{title}</Text>
        {subtitle ? (
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>

      <View style={styles.trailingWrap}>
        {loading ? (
          <ActivityIndicator size="small" color={palette.accentLimeText} />
        ) : (
          <>
            {trailingText ? (
              <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textSecondary }]}>
                {trailingText}
              </Text>
            ) : null}
            {trailing}
            {showChevron ? <ChevronRight size={18} color={palette.textMuted} /> : null}
          </>
        )}
      </View>
    </View>
  );

  const rowBoxStyle: StyleProp<ViewStyle> = [
    styles.rowBox,
    {
      backgroundColor,
      borderColor,
      borderWidth: isFocused || hasError ? 1.5 : 0,
      opacity: disabled ? 0.48 : 1,
    },
    style,
  ];

  return (
    <View style={styles.outer}>
      {onPress ? (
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
          accessibilityLabel={accessibilityLabel ?? defaultLabel}
          accessibilityState={{ disabled: isBlocked, busy: loading }}
          style={({ pressed }) => [
            rowBoxStyle,
            pressed && !isBlocked
              ? { opacity: 0.78, backgroundColor: palette.surfaceElevated }
              : undefined,
          ]}
        >
          {rowContent}
        </Pressable>
      ) : (
        <View
          testID={testID}
          accessible
          accessibilityLabel={accessibilityLabel ?? defaultLabel}
          accessibilityState={{ disabled, busy: loading }}
          style={rowBoxStyle}
        >
          {rowContent}
        </View>
      )}

      {errorMessage ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[TYPE.caption, styles.errorText, { color: palette.errorText }]}
        >
          {errorMessage}
        </Text>
      ) : null}

      {divider ? <View style={[styles.divider, { backgroundColor: palette.divider }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: "100%",
  },
  rowBox: {
    minWidth: 44,
    minHeight: 52,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    justifyContent: "center",
  },
  rowInner: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.md,
  },
  leadingSlot: {
    minWidth: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
    minWidth: 140,
    gap: 2,
  },
  trailingWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.xs + 2,
  },
  errorText: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginTop: SPACING.xs,
  },
});
