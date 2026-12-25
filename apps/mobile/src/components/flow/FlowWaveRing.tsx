import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { useTheme } from "@/src/context/ThemeContext";
import { formatHydrationTotal } from "@/src/lib/format";
import { getAuraDomainTokens, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface FlowWaveRingProps {
  readonly effectiveMl: number;
  readonly targetMl: number;
  readonly size?: number;
  readonly testID?: string;
}

export function FlowWaveRing({
  effectiveMl,
  targetMl,
  size = 124,
  testID = "flow-wave-ring",
}: FlowWaveRingProps) {
  const { palette, reducedMotion } = useTheme();
  const flowTokens = getAuraDomainTokens(palette.mode, "flow");
  const safeTarget = Math.max(1, targetMl);
  const progress = Math.max(0, Math.min(1, effectiveMl / safeTarget));
  const strokeWidth = 10;
  const innerSize = Math.max(48, size - strokeWidth * 2 - 4);
  const fillHeight = Math.round(innerSize * progress);

  const waveOffsetSv = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion || progress <= 0.01) {
      cancelAnimation(waveOffsetSv);
      waveOffsetSv.set(0);
      return;
    }
    waveOffsetSv.set(0);
    waveOffsetSv.set(
      withRepeat(withTiming(-innerSize, { duration: 2800, easing: Easing.linear }), -1, false)
    );
    return () => {
      cancelAnimation(waveOffsetSv);
    };
  }, [innerSize, progress, reducedMotion, waveOffsetSv]);

  const waveAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: waveOffsetSv.get() }],
  }));

  const crestY = 6;
  const q1 = Math.round(innerSize * 0.25);
  const h1 = Math.round(innerSize * 0.5);
  const w = innerSize;
  const wavePath = [
    `M 0 ${crestY}`,
    `Q ${q1} 0 ${h1} ${crestY}`,
    `T ${w} ${crestY}`,
    `Q ${w + q1} 0 ${w + h1} ${crestY}`,
    `T ${w * 2} ${crestY}`,
    `L ${w * 2} 14 L 0 14 Z`,
  ].join(" ");

  return (
    <View testID={testID} style={[styles.wrap, { width: size, height: size }]}>
      <ProgressRing
        size={size}
        strokeWidth={strokeWidth}
        progress={progress}
        color={flowTokens.accent}
      />

      <View
        pointerEvents="none"
        style={[
          styles.innerCircle,
          {
            width: innerSize,
            height: innerSize,
            borderRadius: innerSize / 2,
          },
        ]}
      >
        {fillHeight > 0 ? (
          <View style={[styles.fillBox, { height: fillHeight }]}>
            <Animated.View style={[styles.waveStrip, { width: w * 2 }, waveAnimatedStyle]}>
              <Svg width={w * 2} height={12}>
                <Path d={wavePath} fill={flowTokens.accent} opacity={0.28} />
              </Svg>
            </Animated.View>
            <View
              style={[
                styles.fillBody,
                { backgroundColor: flowTokens.accent, opacity: 0.22 },
              ]}
            />
          </View>
        ) : null}
      </View>

      <View pointerEvents="none" style={[styles.centerLabels, { maxWidth: innerSize - 8 }]}>
        <Text
          style={[TYPE.h3, TABULAR_NUMS, { color: palette.textPrimary, textAlign: "center" }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {formatHydrationTotal(effectiveMl)}
        </Text>
        <Text
          style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary, textAlign: "center" }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          / {formatHydrationTotal(targetMl)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center", position: "relative" },
  innerCircle: { position: "absolute", overflow: "hidden", justifyContent: "flex-end" },
  fillBox: { width: "100%", justifyContent: "flex-start" },
  waveStrip: { height: 12, marginTop: -6 },
  fillBody: { flex: 1, width: "100%" },
  centerLabels: { position: "absolute", alignItems: "center", justifyContent: "center", gap: 1 },
});
