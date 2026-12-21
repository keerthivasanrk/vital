import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowLeftRight, Camera, CheckCircle2, Plus } from "lucide-react-native";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatTrainingStyle, formatWorkoutStatus } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface TodaySessionData {
  readonly id: string;
  readonly title: string;
  readonly training_style: string;
  readonly status: string;
  readonly planned_exercises: readonly {
    readonly name: string;
    readonly sets: number;
    readonly reps: string;
    readonly alternatives?: readonly string[];
  }[];
}

interface TodaySessionCardProps {
  readonly session: TodaySessionData | null;
  readonly selectedStyle: string;
  readonly busy: boolean;
  readonly onPreviewSelectedStyle: () => void;
  readonly onVerify: () => void;
  readonly onSwapExercise: (index: number, alternativeName: string) => void;
  readonly onOpenLogSet: (exerciseName: string) => void;
  readonly onSwitchToHome: () => void;
  readonly onMarkCompleted: () => void;
}

export function TodaySessionCard({
  session,
  selectedStyle,
  busy,
  onPreviewSelectedStyle,
  onVerify,
  onSwapExercise,
  onOpenLogSet,
  onSwitchToHome,
  onMarkCompleted,
}: TodaySessionCardProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={[TYPE.caption, { color: palette.accentAI, fontWeight: "700" }]}>
            {session
              ? `${formatTrainingStyle(session.training_style)} · ${formatWorkoutStatus(session.status)}`
              : "No active session"}
          </Text>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
            {session ? session.title : "Preview a training plan above"}
          </Text>
        </View>
        {session ? (
          <VitalButton
            label="Verify"
            compact
            icon={<Camera size={15} color={palette.accentLimeInk} />}
            onPress={onVerify}
          />
        ) : null}
      </View>

      {!session ? (
        <EmptyState
          title="No active workout plan today"
          description="Select a training style above to review a personalized proposal and day-1 exercises before applying it."
          actionLabel={`Preview ${formatTrainingStyle(selectedStyle)} Plan`}
          onAction={onPreviewSelectedStyle}
          accent="ai"
        />
      ) : session.planned_exercises.length === 0 ? (
        <EmptyState
          title="No planned exercises in this session"
          description="Switch to an express home session or preview a different training programme."
          actionLabel="Switch to Home"
          onAction={onSwitchToHome}
          accent="cyan"
        />
      ) : (
        session.planned_exercises.map((ex, idx) => {
          const firstAlt = ex.alternatives?.[0];
          return (
            <View key={`${ex.name}-${idx}`} style={[styles.exRow, { borderColor: palette.divider }]}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{ex.name}</Text>
                <Text style={[TYPE.caption, styles.tabular, { color: palette.textSecondary }]}>
                  {formatNumber(ex.sets)} sets × {ex.reps}
                </Text>
              </View>
              <View style={styles.actionGroup}>
                {firstAlt ? (
                  <Pressable
                    onPress={() => onSwapExercise(idx, firstAlt)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={`Swap ${ex.name} with ${firstAlt}`}
                    style={[styles.smallBtn, { backgroundColor: palette.surfaceElevated }]}
                  >
                    <ArrowLeftRight size={14} color={palette.accentCyan} />
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => onOpenLogSet(ex.name)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={`Log set for ${ex.name}`}
                  style={[styles.smallBtn, { backgroundColor: palette.accentLimeSoft }]}
                >
                  <Plus size={14} color={palette.accentLimeText} />
                </Pressable>
              </View>
            </View>
          );
        })
      )}

      {session ? (
        <View style={{ gap: SPACING.sm }}>
          <View style={styles.buttonRow}>
            <VitalButton
              label="Switch to Home"
              variant="secondary"
              compact
              disabled={busy}
              style={{ flex: 1, minWidth: 140 }}
              onPress={onSwitchToHome}
            />
            <VitalButton
              label="Mark Completed"
              compact
              disabled={busy || session.status === "completed"}
              icon={<CheckCircle2 size={15} color={palette.accentLimeInk} />}
              style={{ flex: 1, minWidth: 140 }}
              onPress={onMarkCompleted}
            />
          </View>
          <Text style={[TYPE.caption, { color: palette.textMuted }]}>
            Mark Completed logs T0 self-report progress XP. Live camera Verify earns T2 proof for
            Battles &amp; leaderboards.
          </Text>
        </View>
      ) : null}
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
  buttonRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  actionGroup: { flexDirection: "row", gap: 6 },
  exRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  smallBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tabular: { fontVariant: ["tabular-nums"] },
});
