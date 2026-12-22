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
import { Minus, Plus } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface StepperProps {
  readonly value: number;
  readonly onChange: (nextValue: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly label?: string;
  readonly unit?: string;
  readonly formatValue?: (val: number) => string;
  readonly rangeCaption?: string;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: boolean | string;
  readonly focused?: boolean;
  readonly decrementLabel?: string;
  readonly incrementLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

function snapStepperValue(raw: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, raw));
  return Math.round(clamped * 1000) / 1000;
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  unit,
  formatValue,
  rangeCaption,
  disabled = false,
  loading = false,
  error = false,
  focused = false,
  decrementLabel,
  incrementLabel,
  testID,
  style,
}: StepperProps) {
  const { palette } = useTheme();
  const [focusedBtn, setFocusedBtn] = useState<"dec" | "inc" | null>(null);

  const safeStep = step > 0 ? step : 1;
  const clampedValue = snapStepperValue(value, min, max);
  const canDecrement = !disabled && !loading && clampedValue > min;
  const canIncrement = !disabled && !loading && clampedValue < max;
  const hasError = Boolean(error);
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const formatted = formatValue
    ? formatValue(clampedValue)
    : unit
      ? `${clampedValue} ${unit}`
      : String(clampedValue);

  const borderColor = focused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : palette.borderSubtle;

  return (
    <View testID={testID} style={[styles.wrap, style]}>
      {label ? (
        <Text style={[TYPE.callout, { color: palette.textPrimary }]}>{label}</Text>
      ) : null}

      <View
        style={[
          styles.controlBox,
          {
            backgroundColor: hasError ? palette.errorSoft : palette.surfaceElevated,
            borderColor,
            borderWidth: focused || hasError ? 1.5 : 1,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        <Pressable
          disabled={!canDecrement}
          onPress={() => {
            if (!canDecrement) return;
            triggerHaptic("selection");
            onChange(snapStepperValue(clampedValue - safeStep, min, max));
          }}
          onFocus={() => setFocusedBtn("dec")}
          onBlur={() => setFocusedBtn((prev) => (prev === "dec" ? null : prev))}
          accessibilityRole="button"
          accessibilityLabel={decrementLabel ?? `Decrease ${label ?? "value"}`}
          accessibilityState={{ disabled: !canDecrement }}
          style={({ pressed }) => [
            styles.stepBtn,
            {
              backgroundColor: palette.surface,
              borderColor: focusedBtn === "dec" ? palette.accentCyan : palette.borderSubtle,
              borderWidth: focusedBtn === "dec" ? 1.5 : 1,
              opacity: !canDecrement ? 0.38 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Minus size={18} color={palette.textPrimary} />
        </Pressable>

        <View style={styles.valueSlot} accessible accessibilityLiveRegion="polite">
          <Text
            style={[
              TYPE.h3,
              TABULAR_NUMS,
              styles.valueText,
              {
                color: palette.textPrimary,
                opacity: loading ? 0 : 1,
              },
            ]}
          >
            {formatted}
          </Text>
          {loading ? (
            <View style={styles.loaderOverlay} pointerEvents="none">
              <ActivityIndicator size="small" color={palette.accentLimeText} />
            </View>
          ) : null}
        </View>

        <Pressable
          disabled={!canIncrement}
          onPress={() => {
            if (!canIncrement) return;
            triggerHaptic("selection");
            onChange(snapStepperValue(clampedValue + safeStep, min, max));
          }}
          onFocus={() => setFocusedBtn("inc")}
          onBlur={() => setFocusedBtn((prev) => (prev === "inc" ? null : prev))}
          accessibilityRole="button"
          accessibilityLabel={incrementLabel ?? `Increase ${label ?? "value"}`}
          accessibilityState={{ disabled: !canIncrement }}
          style={({ pressed }) => [
            styles.stepBtn,
            {
              backgroundColor: palette.surface,
              borderColor: focusedBtn === "inc" ? palette.accentCyan : palette.borderSubtle,
              borderWidth: focusedBtn === "inc" ? 1.5 : 1,
              opacity: !canIncrement ? 0.38 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Plus size={18} color={palette.textPrimary} />
        </Pressable>
      </View>

      {errorMessage ? (
        <Text accessibilityLiveRegion="polite" style={[TYPE.caption, { color: palette.errorText }]}>
          {errorMessage}
        </Text>
      ) : rangeCaption ? (
        <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
          {rangeCaption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: SPACING.xs + 2,
  },
  controlBox: {
    minHeight: 52,
    borderRadius: RADII.md,
    padding: SPACING.xs,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  valueSlot: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    paddingHorizontal: SPACING.sm,
  },
  valueText: {
    textAlign: "center",
  },
  loaderOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
