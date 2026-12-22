import React, { useCallback, useEffect, useRef, useState } from "react";
import { type StyleProp, StyleSheet, Text, type TextStyle } from "react-native";
import {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import { MOTION_DURATION } from "@/src/lib/motion";
import { TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface NumberTickerProps {
  readonly value: number;
  readonly prefix?: string;
  readonly suffix?: string;
  readonly decimals?: number;
  readonly durationMs?: number;
  readonly style?: StyleProp<TextStyle>;
  readonly color?: string;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
}

function sanitizeNumber(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function sanitizeDecimals(decimals: number): number {
  if (!Number.isFinite(decimals)) return 0;
  return Math.max(0, Math.min(6, Math.floor(decimals)));
}

export function NumberTicker({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  durationMs = MOTION_DURATION.slow,
  style,
  color,
  testID,
  accessibilityLabel,
}: NumberTickerProps) {
  const { palette, reducedMotion } = useTheme();
  const safeTarget = sanitizeNumber(value);
  const safeDecimals = sanitizeDecimals(decimals);
  const safeDuration = Math.max(0, sanitizeNumber(durationMs));
  const factor = Math.pow(10, safeDecimals);

  const tickerSv = useSharedValue(safeTarget);
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const hasMountedRef = useRef(false);

  const commitDisplay = useCallback((nextValue: number) => {
    setDisplayValue(nextValue);
  }, []);

  useAnimatedReaction(
    () => Math.round(tickerSv.get() * factor) / factor,
    (current, previous) => {
      if (previous !== null && current !== previous) {
        scheduleOnRN(commitDisplay, current);
      }
    },
    [commitDisplay, factor]
  );

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    if (reducedMotion || safeDuration <= 0) {
      cancelAnimation(tickerSv);
      tickerSv.set(safeTarget);
      return;
    }

    tickerSv.set(
      withTiming(
        safeTarget,
        { duration: safeDuration, easing: Easing.out(Easing.cubic) },
        (finished) => {
          "worklet";
          if (finished) {
            scheduleOnRN(commitDisplay, safeTarget);
          }
        }
      )
    );

    return () => {
      cancelAnimation(tickerSv);
    };
  }, [commitDisplay, reducedMotion, safeDuration, safeTarget, tickerSv]);

  const shownNumber = reducedMotion || safeDuration <= 0 ? safeTarget : displayValue;
  const formatted = `${prefix}${formatNumber(shownNumber, { decimals: safeDecimals })}${suffix}`;

  return (
    <Text
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? formatted}
      style={[
        TYPE.h2,
        styles.base,
        { color: color ?? palette.textPrimary },
        style,
        TABULAR_NUMS,
      ]}
    >
      {formatted}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    flexShrink: 1,
  },
});
