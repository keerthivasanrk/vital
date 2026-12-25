import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowLeftRight, Camera, CheckCircle2, Play, Plus } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { TodayWorkoutSessionItem } from "@/src/lib/api";
import { formatTrainingStyle, formatWorkoutStatus } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface TodaySessionCardProps {
  readonly session: TodayWorkoutSessionItem | null;
  readonly selectedStyle: string;
  readonly readinessBand?: string | null;
  readonly busy: boolean;
  readonly onPreviewSelectedStyle: () => void;
  readonly onOpenPlayer: () => void;
  readonly onVerify: () => void;
  readonly onSwapExercise: (index: number, alternativeName: string) => void;
  readonly onOpenLogSet: (exerciseName: string) => void;
  readonly onSwitchToHome: () => void;
  readonly onMarkCompleted: () => void;
  readonly onOpenRest?: () => void;
}

export function TodaySessionCard({
  session,
  selectedStyle,
  readinessBand,
  busy,
  onPreviewSelectedStyle,
  onOpenPlayer,
  onVerify,
  onSwapExercise,
  onOpenLogSet,
  onSwitchToHome,
  onMarkCompleted,
  onOpenRest,
}: TodaySessionCardProps) {
  const { palette } = useTheme();
  const isRecoverBand = readinessBand?.toLowerCase() === "recover";

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      {isRecoverBand ? (
        <Banner
          testID="train-readiness-alert"
          tone="warning"
          title={i18n.t("train.recoverAlertTitle")}
          message={i18n.t("train.recoverAlertBody")}
          actionLabel={onOpenRest ? "Open Rest" : undefined}
          onAction={onOpenRest}
        />
      ) : null}

      <View style={styles.rowBetween}>
        <View style={{ flex: 1, minWidth: 160, gap: 4 }}>
          <Text style={[TYPE.caption, { color: palette.accentAI, fontWeight: "700" }]}>
            {session
              ? `${formatTrainingStyle(session.training_style)} · ${formatWorkoutStatus(session.status)}`
              : "No active session"}
          </Text>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
            {session ? session.title : "Preview a training plan above"}
          </Text>
          {session && (session.is_deload || session.readiness_adjusted) ? (
            <View style={styles.badgeRow}>
              {session.is_deload ? <Badge tone="cyan" label={i18n.t("train.deloadBadge")} /> : null}
              {session.readiness_adjusted ? (
                <Badge tone="warning" label={i18n.t("train.readinessAdjusted")} />
              ) : null}
            </View>
          ) : null}
        </View>
        {session ? (
          <View style={styles.headerActions}>
            <VitalButton
              testID="open-workout-player-btn"
              label={i18n.t("train.openPlayer")}
              compact
              icon={<Play size={15} color={palette.accentLimeInk} />}
              onPress={onOpenPlayer}
            />
            <VitalButton
              label="Verify"
              variant="secondary"
              compact
              icon={<Camera size={15} color={palette.textPrimary} />}
              onPress={onVerify}
            />
          </View>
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
              <View style={{ flex: 1, minWidth: 140 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{ex.name}</Text>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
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
              variant="secondary"
              compact
              disabled={busy || session.status === "completed"}
              icon={<CheckCircle2 size={15} color={palette.accentLimeText} />}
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
  headerActions: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  buttonRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  actionGroup: { flexDirection: "row", gap: 6 },
  exRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  smallBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
