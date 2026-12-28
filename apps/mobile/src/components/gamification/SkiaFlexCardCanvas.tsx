import React, { useMemo } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle as SvgCircle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Rect as SvgRect,
  Stop,
} from "react-native-svg";
import {
  Canvas,
  type CanvasRef,
  Circle as SkiaCircle,
  LinearGradient as SkiaLinearGradient,
  matchFont,
  Rect as SkiaRect,
  RoundedRect,
  type SkFont,
  Text as SkiaText,
  vec,
} from "@shopify/react-native-skia";
import type { FlexCardKind, FlexCardStyleKey } from "@/src/lib/api";
import { formatFlexCardKind, formatFlexVerificationBadge } from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export const FLEX_CARD_WIDTH = 328;
export const FLEX_CARD_HEIGHT = 212;

interface StylePaletteSpec {
  readonly gradient: readonly [string, string];
  readonly accent: string;
  readonly secondary: string;
  readonly inkPrimary: string;
  readonly inkSecondary: string;
}

const STYLE_MAP: Readonly<Record<FlexCardStyleKey, StylePaletteSpec>> = {
  aura_dark: {
    gradient: ["#0A1017", "#18232E"],
    accent: "#B8F36B",
    secondary: "#7DCBFF",
    inkPrimary: "#F5F7FA",
    inkSecondary: "#9AA8B5",
  },
  aura_lime: {
    gradient: ["#102015", "#1F3B1F"],
    accent: "#B8F36B",
    secondary: "#A99AFF",
    inkPrimary: "#F5F7FA",
    inkSecondary: "#C5D7C6",
  },
  flex_aura_prism: {
    gradient: ["#171332", "#1B3344"],
    accent: "#A99AFF",
    secondary: "#7DCBFF",
    inkPrimary: "#F5F7FA",
    inkSecondary: "#C6CEE0",
  },
};

function safeMatchFont(fontSize: number, fontWeight: "normal" | "bold" | "600"): SkFont | null {
  try {
    const family = Platform.select({ ios: "Helvetica", default: "sans-serif" }) ?? "sans-serif";
    return matchFont({ fontFamily: family, fontSize, fontWeight }) ?? null;
  } catch {
    return null;
  }
}

export interface SkiaFlexCardCanvasProps {
  readonly cardKind: FlexCardKind | string;
  readonly styleKey: FlexCardStyleKey | string;
  readonly title: string;
  readonly metricSummary: string;
  readonly athleteName: string;
  readonly hideBodyWeight: boolean;
  readonly verificationBadge: string;
  readonly canvasRef?: React.RefObject<CanvasRef | null>;
  readonly testID?: string;
}

export function SkiaFlexCardCanvas({
  cardKind,
  styleKey,
  title,
  metricSummary,
  athleteName,
  hideBodyWeight,
  verificationBadge,
  canvasRef,
  testID,
}: SkiaFlexCardCanvasProps) {
  const visual = STYLE_MAP[styleKey as FlexCardStyleKey] ?? STYLE_MAP.aura_dark;
  const kindLabel = formatFlexCardKind(cardKind).toUpperCase();
  const badgeLabel = formatFlexVerificationBadge(verificationBadge);
  const privacyLine = hideBodyWeight ? "Body weight hidden · Privacy first" : "VITAL Milestone";

  const titleFont = useMemo(() => safeMatchFont(22, "bold"), []);
  const bodyFont = useMemo(() => safeMatchFont(15, "600"), []);
  const captionFont = useMemo(() => safeMatchFont(11, "normal"), []);
  const hasSkiaFonts = Boolean(titleFont && bodyFont && captionFont);
  const canUseSkiaCanvas = Platform.OS !== "web" && Boolean(Canvas);

  return (
    <View testID={testID ?? "flex-card-preview-wrap"} style={styles.wrap}>
      {canUseSkiaCanvas ? (
        <Canvas
          ref={canvasRef}
          testID="skia-flex-canvas"
          style={styles.canvas}
        >
          <RoundedRect x={0} y={0} width={FLEX_CARD_WIDTH} height={FLEX_CARD_HEIGHT} r={22}>
            <SkiaLinearGradient
              start={vec(0, 0)}
              end={vec(FLEX_CARD_WIDTH, FLEX_CARD_HEIGHT)}
              colors={[visual.gradient[0], visual.gradient[1]]}
            />
          </RoundedRect>
          <SkiaCircle cx={FLEX_CARD_WIDTH - 36} cy={42} r={54} color={`${visual.accent}24`} />
          <SkiaCircle cx={FLEX_CARD_WIDTH - 78} cy={176} r={44} color={`${visual.secondary}20`} />
          <SkiaRect x={0} y={24} width={5} height={FLEX_CARD_HEIGHT - 48} color={visual.accent} />

          {hasSkiaFonts && captionFont && titleFont && bodyFont ? (
            <>
              <SkiaText x={22} y={34} text={`VITAL · ${kindLabel}`} font={captionFont} color={visual.accent} />
              <SkiaText x={22} y={82} text={title.slice(0, 28)} font={titleFont} color={visual.inkPrimary} />
              <SkiaText x={22} y={114} text={metricSummary.slice(0, 38)} font={bodyFont} color={visual.secondary} />
              <SkiaText x={22} y={156} text={`${athleteName} · ${badgeLabel}`} font={captionFont} color={visual.inkSecondary} />
              <SkiaText x={22} y={182} text={privacyLine} font={captionFont} color={visual.inkSecondary} />
            </>
          ) : null}
        </Canvas>
      ) : null}

      {!canUseSkiaCanvas || !hasSkiaFonts ? (
        <View
          testID="flex-card-svg-fallback"
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.fallbackOverlay]}
        >
          <Svg width={FLEX_CARD_WIDTH} height={FLEX_CARD_HEIGHT} style={StyleSheet.absoluteFill}>
            <Defs>
              <SvgLinearGradient id="flexBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={visual.gradient[0]} />
                <Stop offset="100%" stopColor={visual.gradient[1]} />
              </SvgLinearGradient>
            </Defs>
            <SvgRect width={FLEX_CARD_WIDTH} height={FLEX_CARD_HEIGHT} rx={22} fill="url(#flexBgGrad)" />
            <SvgCircle cx={FLEX_CARD_WIDTH - 36} cy={42} r={54} fill={visual.accent} fillOpacity={0.14} />
            <SvgCircle cx={FLEX_CARD_WIDTH - 78} cy={176} r={44} fill={visual.secondary} fillOpacity={0.12} />
            <SvgRect x={0} y={24} width={5} height={FLEX_CARD_HEIGHT - 48} rx={3} fill={visual.accent} />
          </Svg>

          <View style={styles.overlayBody}>
            <Text style={[TYPE.caption, { color: visual.accent, fontWeight: "700", letterSpacing: 0.8 }]}>
              VITAL · {kindLabel}
            </Text>
            <View style={styles.centerBlock}>
              <Text style={[TYPE.h2, { color: visual.inkPrimary }]} numberOfLines={2}>
                {title}
              </Text>
              <Text style={[TYPE.bodyStrong, { color: visual.secondary }]} numberOfLines={2}>
                {metricSummary}
              </Text>
            </View>
            <View style={styles.footerBlock}>
              <Text style={[TYPE.caption, { color: visual.inkSecondary }]}>
                {athleteName} · {badgeLabel}
              </Text>
              <Text style={[TYPE.caption, { color: visual.inkSecondary }]}>{privacyLine}</Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: FLEX_CARD_WIDTH,
    height: FLEX_CARD_HEIGHT,
    alignSelf: "center",
    borderRadius: RADII.lg,
    overflow: "hidden",
    position: "relative",
  },
  canvas: { width: FLEX_CARD_WIDTH, height: FLEX_CARD_HEIGHT },
  fallbackOverlay: { borderRadius: RADII.lg, overflow: "hidden" },
  overlayBody: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    justifyContent: "space-between",
  },
  centerBlock: { gap: 4 },
  footerBlock: { gap: 2 },
});
