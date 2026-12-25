import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";
import { Badge } from "@/src/components/ui/Badge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import {
  formatPaceMinPerKm,
  type SplitRecord,
  type TrackPoint,
} from "@/src/lib/runCycleMath";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

function buildRouteSvgPoints(points: readonly TrackPoint[]): string {
  if (points.length < 2) return "";
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const spanLat = Math.max(1e-5, maxLat - minLat);
  const spanLng = Math.max(1e-5, maxLng - minLng);
  return points
    .map((p) => {
      const x = Math.round(12 + ((p.lng - minLng) / spanLng) * 156);
      const y = Math.round(68 - ((p.lat - minLat) / spanLat) * 56);
      return `${x},${y}`;
    })
    .join(" ");
}

interface RunCycleSplitsPreviewProps {
  readonly paceSecPerKm: number;
  readonly effortLabel: string;
  readonly trackPoints: readonly TrackPoint[];
  readonly splits: readonly SplitRecord[];
}

export function RunCycleSplitsPreview({
  paceSecPerKm,
  effortLabel,
  trackPoints,
  splits,
}: RunCycleSplitsPreviewProps) {
  const { palette } = useTheme();
  const svgPoints = buildRouteSvgPoints(trackPoints);
  const startCoord = svgPoints ? svgPoints.split(" ")[0].split(",") : null;

  return (
    <VitalSurface style={{ gap: SPACING.sm }}>
      <View style={styles.rowBetween}>
        <Text
          testID="cardio-live-pace"
          style={[TYPE.h3, TABULAR_NUMS, { color: palette.accentLimeText }]}
        >
          {formatPaceMinPerKm(paceSecPerKm)}
        </Text>
        <Badge tone="cyan" label={effortLabel} />
      </View>

      {svgPoints ? (
        <View
          testID="cardio-route-svg"
          style={[styles.routeBox, { backgroundColor: palette.surfaceElevated }]}
        >
          <Svg width="100%" height={80} viewBox="0 0 180 80">
            <Polyline
              points={svgPoints}
              fill="none"
              stroke={palette.accentLime}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {startCoord ? (
              <Circle cx={startCoord[0]} cy={startCoord[1]} r={4} fill={palette.accentCyan} />
            ) : null}
          </Svg>
        </View>
      ) : null}

      {splits.map((split) => (
        <View
          key={split.splitNumber}
          style={[styles.splitRow, { borderBottomColor: palette.divider }]}
        >
          <Text
            style={[TYPE.caption, TABULAR_NUMS, { color: palette.textPrimary, fontWeight: "700" }]}
          >
            Km {formatNumber(split.splitNumber)}
          </Text>
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
            {formatNumber(split.distanceKm, { decimals: 2 })} km
          </Text>
          <Text
            style={[TYPE.caption, TABULAR_NUMS, { color: palette.accentCyan, fontWeight: "700" }]}
          >
            {split.paceLabel}
          </Text>
        </View>
      ))}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  routeBox: { borderRadius: RADII.md, padding: SPACING.xs, alignItems: "center" },
  splitRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
