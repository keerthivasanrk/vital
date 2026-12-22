import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { MOTION_DURATION } from "@/src/lib/motion";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface SegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
  readonly accessibilityLabel?: string;
}

export interface SegmentedControlProps<T extends string> {
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (nextValue: T) => void;
  readonly disabled?: boolean;
  readonly error?: boolean | string;
  readonly focused?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  error = false,
  focused = false,
  accessibilityLabel,
  testID,
  style,
}: SegmentedControlProps<T>) {
  const { palette, reducedMotion } = useTheme();
  const [focusedValue, setFocusedValue] = useState<T | null>(null);

  const hasError = Boolean(error);
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const containerBorder = focused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : palette.borderSubtle;

  return (
    <View style={[styles.wrap, style]}>
      <View
        testID={testID}
        accessibilityRole="tablist"
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.track,
          {
            backgroundColor: palette.surfaceElevated,
            borderColor: containerBorder,
            borderWidth: focused || hasError ? 1.5 : 1,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {options.map((option) => {
            const isActive = option.value === value;
            const isOptionDisabled = disabled || Boolean(option.disabled);
            const isItemFocused = focusedValue === option.value;

            return (
              <Animated.View
                key={option.value}
                layout={
                  reducedMotion
                    ? undefined
                    : LinearTransition.duration(MOTION_DURATION.normal)
                }
                style={styles.segmentWrap}
              >
                <Pressable
                  disabled={isOptionDisabled}
                  onPress={() => {
                    if (isOptionDisabled || isActive) return;
                    triggerHaptic("selection");
                    onChange(option.value);
                  }}
                  onFocus={() => setFocusedValue(option.value)}
                  onBlur={() =>
                    setFocusedValue((prev) => (prev === option.value ? null : prev))
                  }
                  accessibilityRole="tab"
                  accessibilityLabel={option.accessibilityLabel ?? option.label}
                  accessibilityState={{
                    selected: isActive,
                    disabled: isOptionDisabled,
                  }}
                  style={({ pressed }) => [
                    styles.segment,
                    {
                      backgroundColor: isActive ? palette.accentLime : "transparent",
                      borderColor: isItemFocused ? palette.accentCyan : "transparent",
                      borderWidth: isItemFocused ? 1.5 : 0,
                      opacity: isOptionDisabled ? 0.45 : pressed ? 0.84 : 1,
                    },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={2.2}
                    style={[
                      TYPE.callout,
                      styles.segmentLabel,
                      {
                        color: isActive ? palette.accentLimeInk : palette.textPrimary,
                        fontWeight: isActive ? "700" : "500",
                      },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              </Animated.View>
            );
          })}
        </ScrollView>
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
  wrap: {
    gap: SPACING.xs,
  },
  track: {
    borderRadius: RADII.pill,
    padding: SPACING.xs,
  },
  scrollContent: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
  },
  segmentWrap: {
    flexGrow: 1,
    flexShrink: 0,
  },
  segment: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentLabel: {
    textAlign: "center",
  },
});
