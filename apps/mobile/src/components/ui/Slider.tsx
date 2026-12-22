import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  type AccessibilityActionEvent, ActivityIndicator, type LayoutChangeEvent, Pressable,
  type StyleProp, StyleSheet, Text, View, type ViewStyle,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Minus, Plus } from "lucide-react-native";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { MOTION_SPRINGS } from "@/src/lib/motion";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface SliderProps {
  readonly label: string;
  readonly value: number;
  readonly onChange: (nextValue: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly unit?: string;
  readonly formatValue?: (val: number) => string;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: boolean | string;
  readonly focused?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

interface StepBtnProps {
  readonly kind: "dec" | "inc";
  readonly label: string;
  readonly disabled: boolean;
  readonly isFocused: boolean;
  readonly onPress: () => void;
  readonly onFocusChange: (focused: boolean) => void;
}

function snapSliderValue(raw: number, min: number, max: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  const clamped = Math.min(max, Math.max(min, raw));
  const snapped = min + Math.round((clamped - min) / safeStep) * safeStep;
  return Math.min(max, Math.max(min, Math.round(snapped * 1000) / 1000));
}

function toRatio(value: number, min: number, max: number): number {
  return max <= min ? 0 : Math.min(1, Math.max(0, (value - min) / (max - min)));
}

function SliderStepButton({ kind, label, disabled, isFocused, onPress, onFocusChange }: StepBtnProps) {
  const { palette } = useTheme();
  const Icon = kind === "dec" ? Minus : Plus;
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
      accessibilityRole="button"
      accessibilityLabel={`${kind === "dec" ? "Decrease" : "Increase"} ${label}`}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.stepBtn,
        {
          backgroundColor: palette.surfaceElevated,
          borderColor: isFocused ? palette.accentCyan : palette.borderSubtle,
          borderWidth: isFocused ? 1.5 : 1,
          opacity: disabled ? 0.38 : pressed ? 0.8 : 1,
        },
      ]}
    >
      <Icon size={16} color={palette.textPrimary} />
    </Pressable>
  );
}

export function Slider({
  label, value, onChange, min = 0, max = 100, step = 1, unit, formatValue,
  disabled = false, loading = false, error = false, focused = false, testID, style,
}: SliderProps) {
  const { palette, reducedMotion } = useTheme();
  const [focusedBtn, setFocusedBtn] = useState<"dec" | "inc" | null>(null);

  const safeStep = step > 0 ? step : 1;
  const clampedValue = snapSliderValue(value, min, max, safeStep);
  const targetRatio = toRatio(clampedValue, min, max);
  const isBlocked = disabled || loading;
  const hasError = Boolean(error);
  const errorMessage = typeof error === "string" && error.trim().length > 0 ? error.trim() : null;
  const displayValue = formatValue ? formatValue(clampedValue) : unit ? `${clampedValue} ${unit}` : String(clampedValue);

  const ratioSv = useSharedValue(targetRatio);
  const trackWidthSv = useSharedValue(0);

  useEffect(() => {
    ratioSv.set(reducedMotion ? targetRatio : withSpring(targetRatio, MOTION_SPRINGS.snappy));
  }, [ratioSv, reducedMotion, targetRatio]);

  const commitRatio = useCallback(
    (ratio: number) => {
      const next = snapSliderValue(min + ratio * (max - min), min, max, safeStep);
      if (next !== clampedValue) {
        triggerHaptic("selection");
        onChange(next);
      }
    },
    [clampedValue, max, min, onChange, safeStep]
  );

  const stepBy = useCallback(
    (delta: number) => {
      if (isBlocked) return;
      const next = snapSliderValue(clampedValue + delta, min, max, safeStep);
      if (next !== clampedValue) {
        triggerHaptic("selection");
        onChange(next);
      }
    },
    [clampedValue, isBlocked, max, min, onChange, safeStep]
  );

  const panGesture = useMemo(() => {
    const syncDrag = (x: number) => {
      "worklet";
      const width = trackWidthSv.get();
      if (width <= 0) return;
      const nextRatio = Math.max(0, Math.min(1, x / width));
      ratioSv.set(nextRatio);
      scheduleOnRN(commitRatio, nextRatio);
    };
    return Gesture.Pan().enabled(!isBlocked).onBegin((e) => syncDrag(e.x)).onUpdate((e) => syncDrag(e.x));
  }, [commitRatio, isBlocked, ratioSv, trackWidthSv]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${Math.round(ratioSv.get() * 1000) / 10}%` }));
  const thumbStyle = useAnimatedStyle(() => ({ left: `${Math.round(ratioSv.get() * 1000) / 10}%` }));

  const handleTrackLayout = (event: LayoutChangeEvent) => trackWidthSv.set(event.nativeEvent.layout.width);
  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === "increment") stepBy(safeStep);
    else if (event.nativeEvent.actionName === "decrement") stepBy(-safeStep);
  };

  const accentColor = hasError ? palette.error : palette.accentLime;
  const borderColor = focused ? palette.accentCyan : hasError ? palette.error : palette.borderSubtle;

  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: hasError ? palette.errorSoft : palette.surface,
          borderColor,
          borderWidth: focused || hasError ? 1.5 : 1,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[TYPE.callout, { color: palette.textPrimary }]}>{label}</Text>
        <View style={styles.readoutWrap}>
          {loading ? <ActivityIndicator size="small" color={palette.accentLimeText} /> : null}
          <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>{displayValue}</Text>
        </View>
      </View>

      <View style={styles.controlsRow}>
        <SliderStepButton
          kind="dec"
          label={label}
          disabled={isBlocked || clampedValue <= min}
          isFocused={focusedBtn === "dec"}
          onPress={() => stepBy(-safeStep)}
          onFocusChange={(isFocused) => setFocusedBtn(isFocused ? "dec" : null)}
        />

        <GestureDetector gesture={panGesture}>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={label}
            accessibilityValue={{ min, max, now: clampedValue, text: displayValue }}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={handleAccessibilityAction}
            onLayout={handleTrackLayout}
            style={styles.trackTouchArea}
          >
            <View style={[styles.track, { backgroundColor: palette.surfaceElevated }]}>
              <Animated.View style={[styles.fill, { backgroundColor: accentColor }, fillStyle]} />
            </View>
            <Animated.View
              style={[styles.thumb, { backgroundColor: palette.surface, borderColor: accentColor }, thumbStyle]}
            />
          </View>
        </GestureDetector>

        <SliderStepButton
          kind="inc"
          label={label}
          disabled={isBlocked || clampedValue >= max}
          isFocused={focusedBtn === "inc"}
          onPress={() => stepBy(safeStep)}
          onFocusChange={(isFocused) => setFocusedBtn(isFocused ? "inc" : null)}
        />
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
  card: { borderRadius: RADII.md, padding: SPACING.md, gap: SPACING.sm },
  headerRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  readoutWrap: { flexDirection: "row", alignItems: "center", gap: SPACING.xs },
  controlsRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  stepBtn: { minWidth: 44, minHeight: 44, borderRadius: RADII.pill, alignItems: "center", justifyContent: "center" },
  trackTouchArea: { flex: 1, minHeight: 44, justifyContent: "center", position: "relative" },
  track: { height: 8, borderRadius: RADII.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: RADII.pill },
  thumb: { position: "absolute", width: 24, height: 24, borderRadius: 12, borderWidth: 3, marginLeft: -12 },
});
