import React from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import { useTheme } from "@/src/context/ThemeContext";
import { getAuraDomainTokens } from "@/src/theme/tokens";

export type IllustrationKind =
  | "nutrition"
  | "hydration"
  | "workout"
  | "community"
  | "search"
  | "celebration"
  | "default";

export interface IllustrationProps {
  readonly kind?: IllustrationKind;
  readonly size?: number;
  readonly accentColor?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled illustration kind: ${String(value)}`);
}

function renderArtwork(
  kind: IllustrationKind,
  colors: { readonly primary: string; readonly secondary: string; readonly stroke: string }
): React.ReactNode {
  switch (kind) {
    case "nutrition":
      return (
        <>
          <Circle cx={36} cy={36} r={16} stroke={colors.primary} strokeWidth={2} fill="none" />
          <Path
            d="M23 37C23 44.2 28.8 50 36 50C43.2 50 49 44.2 49 37H23Z"
            stroke={colors.primary}
            strokeWidth={2}
            fill="none"
          />
          <Circle cx={32} cy={32} r={3} fill={colors.secondary} />
          <Circle cx={40} cy={31} r={2.5} fill={colors.primary} />
        </>
      );
    case "hydration":
      return (
        <>
          <Circle
            cx={36}
            cy={36}
            r={22}
            stroke={colors.secondary}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            fill="none"
          />
          <Path
            d="M36 18C36 18 25 31.5 25 39.5C25 45.6 29.9 50.5 36 50.5C42.1 50.5 47 45.6 47 39.5C47 31.5 36 18 36 18Z"
            stroke={colors.primary}
            strokeWidth={2.2}
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M31.5 41.5C32.2 44.1 34.4 45.8 37 46"
            stroke={colors.secondary}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case "workout":
      return (
        <>
          <Circle
            cx={36}
            cy={36}
            r={21}
            stroke={colors.secondary}
            strokeWidth={1.5}
            strokeDasharray="3 4"
            fill="none"
          />
          <Line
            x1={23}
            y1={36}
            x2={49}
            y2={36}
            stroke={colors.primary}
            strokeWidth={2.6}
            strokeLinecap="round"
          />
          <Rect x={19} y={28} width={5} height={16} rx={2} fill={colors.primary} />
          <Rect x={48} y={28} width={5} height={16} rx={2} fill={colors.primary} />
          <Rect x={15} y={31} width={3} height={10} rx={1.5} fill={colors.secondary} />
          <Rect x={54} y={31} width={3} height={10} rx={1.5} fill={colors.secondary} />
        </>
      );
    case "community":
      return (
        <>
          <Circle cx={30} cy={35} r={10} stroke={colors.primary} strokeWidth={2} fill="none" />
          <Circle cx={42} cy={35} r={10} stroke={colors.secondary} strokeWidth={2} fill="none" />
          <Circle cx={36} cy={24} r={3.5} fill={colors.primary} />
          <Path
            d="M28 48C31 44.5 41 44.5 44 48"
            stroke={colors.stroke}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case "search":
      return (
        <>
          <Circle cx={33} cy={33} r={12} stroke={colors.primary} strokeWidth={2.2} fill="none" />
          <Line
            x1={42}
            y1={42}
            x2={51}
            y2={51}
            stroke={colors.secondary}
            strokeWidth={2.6}
            strokeLinecap="round"
          />
          <Circle cx={30} cy={30} r={3} fill={colors.secondary} />
        </>
      );
    case "celebration":
      return (
        <>
          <Path
            d="M36 18L40.2 29.8L52 34L40.2 38.2L36 50L31.8 38.2L20 34L31.8 29.8L36 18Z"
            stroke={colors.primary}
            strokeWidth={2}
            strokeLinejoin="round"
            fill="none"
          />
          <Circle cx={22} cy={22} r={2.5} fill={colors.secondary} />
          <Circle cx={50} cy={22} r={2} fill={colors.primary} />
          <Circle cx={50} cy={47} r={2.5} fill={colors.secondary} />
        </>
      );
    case "default":
      return (
        <>
          <Circle
            cx={36}
            cy={36}
            r={18}
            stroke={colors.primary}
            strokeWidth={1.8}
            strokeDasharray="4 4"
            fill="none"
          />
          <Path
            d="M27 36.5L33 42.5L45 30.5"
            stroke={colors.primary}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );
    default:
      return assertNever(kind);
  }
}

export function AuraIllustration({
  kind = "default",
  size = 72,
  accentColor,
  testID,
  style,
}: IllustrationProps) {
  const { palette } = useTheme();
  const fuel = getAuraDomainTokens(palette.mode, "fuel");
  const flow = getAuraDomainTokens(palette.mode, "flow");
  const train = getAuraDomainTokens(palette.mode, "train");
  const vita = getAuraDomainTokens(palette.mode, "vita");

  const paletteMap: Record<IllustrationKind, { readonly primary: string; readonly secondary: string }> = {
    nutrition: { primary: accentColor ?? fuel.accent, secondary: palette.warning },
    hydration: { primary: accentColor ?? flow.accent, secondary: palette.accentCyan },
    workout: { primary: accentColor ?? train.accent, secondary: vita.accent },
    community: { primary: accentColor ?? palette.accentLimeText, secondary: palette.accentCyan },
    search: { primary: accentColor ?? palette.accentAI, secondary: palette.accentCyan },
    celebration: { primary: accentColor ?? palette.accentLimeText, secondary: palette.accentAI },
    default: { primary: accentColor ?? palette.accentLimeText, secondary: palette.accentCyan },
  };

  const chosen = paletteMap[kind];

  return (
    <View testID={testID} accessible={false} style={[styles.wrap, style]}>
      <Svg width={size} height={size} viewBox="0 0 72 72">
        <Circle
          cx={36}
          cy={36}
          r={32}
          fill={palette.surfaceElevated}
          stroke={palette.borderSubtle}
          strokeWidth={1.5}
        />
        {renderArtwork(kind, {
          primary: chosen.primary,
          secondary: chosen.secondary,
          stroke: palette.textSecondary,
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
  },
});
