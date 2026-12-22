import React, { useEffect } from "react";
import { Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useDerivedValue, useSharedValue, withTiming } from "react-native-reanimated";
import {
  Canvas,
  LinearGradient as SkiaLinearGradient,
  Path as SkiaPath,
  SweepGradient,
  vec,
} from "@shopify/react-native-skia";
import {
  buildCircleSvgPath,
  clampUnit,
  getRingSegmentMetrics,
  getRingSegmentStart,
  type ProgressRingSegment,
  SvgRingFallback,
} from "@/src/components/ui/ProgressRingFallback";
import { useTheme } from "@/src/context/ThemeContext";
import { MOTION_DURATION } from "@/src/lib/motion";
import { TYPE } from "@/src/theme/tokens";

export type { ProgressRingSegment };

export interface ProgressRingProps {
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly progress: number;
  readonly color?: string;
  readonly label?: string;
  readonly sublabel?: string;
  readonly segments?: readonly ProgressRingSegment[];
  readonly animate?: boolean;
  readonly testID?: string;
}

interface SkiaSegmentArcProps {
  readonly circlePath: string;
  readonly slotStart: number;
  readonly slotSpan: number;
  readonly progress: number;
  readonly strokeWidth: number;
  readonly size: number;
  readonly colors: readonly [string, string];
  readonly animate: boolean;
  readonly reducedMotion: boolean;
}

function SkiaSegmentArc({
  circlePath,
  slotStart,
  slotSpan,
  progress,
  strokeWidth,
  size,
  colors,
  animate,
  reducedMotion,
}: SkiaSegmentArcProps) {
  const targetEnd = slotStart + slotSpan * clampUnit(progress);
  const endSv = useSharedValue(targetEnd);

  useEffect(() => {
    if (!animate || reducedMotion) {
      endSv.set(targetEnd);
    } else {
      endSv.set(withTiming(targetEnd, { duration: MOTION_DURATION.slow }));
    }
  }, [animate, endSv, reducedMotion, targetEnd]);

  const opacitySv = useDerivedValue(() => (endSv.value > slotStart + 0.002 ? 1 : 0));

  return (
    <SkiaPath
      path={circlePath}
      style="stroke"
      strokeWidth={strokeWidth}
      strokeCap="round"
      start={slotStart}
      end={endSv}
      opacity={opacitySv}
    >
      <SkiaLinearGradient start={vec(0, 0)} end={vec(size, size)} colors={[colors[0], colors[1]]} />
    </SkiaPath>
  );
}

export function ProgressRing({
  size = 112,
  strokeWidth = 10,
  progress,
  color,
  label,
  sublabel,
  segments,
  animate = true,
  testID,
}: ProgressRingProps) {
  const { palette, reducedMotion } = useTheme();
  const { fontScale } = useWindowDimensions();
  const ringScale = fontScale > 1.25 ? Math.min(1.4, 1 + (fontScale - 1.25) * 0.5) : 1;
  const effectiveSize = Math.round(size * ringScale);

  const clamped = clampUnit(progress);
  const strokeColor = color ?? palette.accentLime;
  const pct = Math.round(clamped * 100);
  const center = effectiveSize / 2;
  const radius = Math.max(4, (effectiveSize - strokeWidth) / 2);
  const circlePath = buildCircleSvgPath(center, radius);

  const progressSv = useSharedValue(clamped);

  useEffect(() => {
    if (!animate || reducedMotion) {
      progressSv.set(clamped);
    } else {
      progressSv.set(withTiming(clamped, { duration: MOTION_DURATION.slow }));
    }
  }, [animate, clamped, progressSv, reducedMotion]);

  const singleOpacitySv = useDerivedValue(() => (progressSv.value > 0.002 ? 1 : 0));
  const useSkia = Platform.OS !== "web" && typeof Canvas === "function";

  const segmentList = segments && segments.length > 0 ? segments : null;
  const metrics = getRingSegmentMetrics(segmentList ? segmentList.length : 1);

  return (
    <View
      testID={testID}
      style={[styles.wrap, { minWidth: effectiveSize, minHeight: effectiveSize }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={sublabel ?? label ?? "Progress"}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      {useSkia ? (
        <Canvas style={{ width: effectiveSize, height: effectiveSize }}>
          {segmentList ? (
            segmentList.map((seg, index) => {
              const slotStart = getRingSegmentStart(index, metrics);
              return (
                <React.Fragment key={seg.key}>
                  <SkiaPath
                    path={circlePath}
                    style="stroke"
                    strokeWidth={strokeWidth}
                    strokeCap="round"
                    start={slotStart}
                    end={slotStart + metrics.slotSpan}
                    color={palette.borderSubtle}
                  />
                  <SkiaSegmentArc
                    circlePath={circlePath}
                    slotStart={slotStart}
                    slotSpan={metrics.slotSpan}
                    progress={seg.progress}
                    strokeWidth={strokeWidth}
                    size={effectiveSize}
                    colors={seg.colors}
                    animate={animate}
                    reducedMotion={reducedMotion}
                  />
                </React.Fragment>
              );
            })
          ) : (
            <>
              <SkiaPath
                path={circlePath}
                style="stroke"
                strokeWidth={strokeWidth}
                start={0}
                end={1}
                color={palette.borderSubtle}
              />
              <SkiaPath
                path={circlePath}
                style="stroke"
                strokeWidth={strokeWidth}
                strokeCap="round"
                start={0}
                end={progressSv}
                opacity={singleOpacitySv}
              >
                <SweepGradient c={vec(center, center)} colors={[strokeColor, strokeColor]} />
              </SkiaPath>
            </>
          )}
        </Canvas>
      ) : (
        <SvgRingFallback
          size={effectiveSize}
          strokeWidth={strokeWidth}
          clamped={clamped}
          strokeColor={strokeColor}
          trackColor={palette.borderSubtle}
          segments={segmentList ?? undefined}
        />
      )}

      <View style={[styles.center, { paddingHorizontal: strokeWidth + 4, maxWidth: effectiveSize }]}>
        {label ? (
          <Text
            style={[TYPE.h3, styles.tabular, { color: palette.textPrimary, textAlign: "center" }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {label}
          </Text>
        ) : null}
        {sublabel ? (
          <Text
            style={[TYPE.caption, styles.tabular, { color: palette.textSecondary, textAlign: "center" }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {sublabel}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", alignItems: "center", justifyContent: "center", gap: 1 },
  tabular: { fontVariant: ["tabular-nums"] },
});
