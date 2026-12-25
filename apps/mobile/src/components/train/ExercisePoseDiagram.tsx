import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { resolvePoseSpec } from "@/src/components/train/poseDiagramData";
import { Badge } from "@/src/components/ui/Badge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

interface ExercisePoseDiagramProps {
  readonly poseKey: string | null | undefined;
  readonly exerciseName: string;
}

export function ExercisePoseDiagram({ poseKey, exerciseName }: ExercisePoseDiagramProps) {
  const { palette } = useTheme();
  const { resolvedKey, spec } = resolvePoseSpec(poseKey);

  return (
    <VitalSurface testID="exercise-pose-diagram" elevated style={{ gap: SPACING.sm }}>
      <View style={styles.headerRow}>
        <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
          {spec.title}
        </Text>
        <Badge tone="cyan" label="Offline Biomechanics" />
      </View>

      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${exerciseName} form diagram: ${spec.title}. ${spec.cueSummary}`}
        style={[
          styles.canvasWrap,
          { backgroundColor: palette.surface, borderColor: palette.borderSubtle },
        ]}
      >
        <Svg width="100%" height={150} viewBox="0 0 200 140" testID={`pose-svg-${resolvedKey}`}>
          {spec.segments.map((seg, idx) => (
            <Line
              key={`seg-${idx}`}
              x1={seg.x1}
              y1={seg.y1}
              x2={seg.x2}
              y2={seg.y2}
              stroke={seg.kind === "prop" ? palette.textMuted : palette.textPrimary}
              strokeWidth={seg.kind === "prop" ? 2.5 : 4}
              strokeLinecap="round"
              strokeDasharray={seg.kind === "prop" ? "4 4" : undefined}
            />
          ))}
          {spec.motionArc ? (
            <Path
              d={spec.motionArc}
              stroke={palette.accentCyan}
              strokeWidth={2.5}
              fill="none"
              strokeLinecap="round"
            />
          ) : null}
          <Circle
            cx={spec.head.cx}
            cy={spec.head.cy}
            r={spec.head.r}
            fill={palette.surfaceElevated}
            stroke={palette.textPrimary}
            strokeWidth={3}
          />
          {spec.joints.map((pt, idx) => (
            <Circle
              key={`joint-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r={pt.focus ? 4.5 : 3.2}
              fill={pt.focus ? palette.accentLime : palette.accentCyan}
            />
          ))}
        </Svg>
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{spec.cueSummary}</Text>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  canvasWrap: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingVertical: SPACING.xs,
    alignItems: "center",
    justifyContent: "center",
  },
});
