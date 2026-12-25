import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Calendar, ChevronRight } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { WorkoutSessionSummaryItem } from "@/src/lib/api";
import { formatTrainingStyle, formatWorkoutStatus } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface TrainWeeklyScheduleCardProps {
  readonly sessions: readonly WorkoutSessionSummaryItem[];
  readonly onOpenSession: (sessionId: string) => void;
  readonly onPreviewPlan: () => void;
}

export function TrainWeeklyScheduleCard({
  sessions,
  onOpenSession,
  onPreviewPlan,
}: TrainWeeklyScheduleCardProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.rowBetween}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {i18n.t("train.weeklySchedule")}
        </Text>
        <Calendar size={18} color={palette.accentCyan} />
      </View>

      {sessions.length === 0 ? (
        <EmptyState
          title="No upcoming weekly sessions"
          description="Preview a training modality above to populate your weekly schedule."
          actionLabel="Preview Plan"
          onAction={onPreviewPlan}
          accent="cyan"
        />
      ) : (
        <View style={{ gap: SPACING.sm }}>
          {sessions.slice(0, 7).map((sess) => (
            <Pressable
              key={sess.id}
              testID={`weekly-session-${sess.id}`}
              onPress={() => onOpenSession(sess.id)}
              accessibilityRole="button"
              accessibilityLabel={`Open ${sess.title} on ${sess.scheduled_date}`}
              style={({ pressed }) => [
                styles.sessionCard,
                {
                  backgroundColor: palette.surfaceElevated,
                  borderColor: palette.borderSubtle,
                  opacity: pressed ? 0.84 : 1,
                },
              ]}
            >
              <View style={{ flex: 1, minWidth: 160, gap: 4 }}>
                <View style={styles.metaRow}>
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.accentCyan, fontWeight: "700" }]}>
                    {sess.scheduled_date}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {formatTrainingStyle(sess.training_style)} · {formatWorkoutStatus(sess.status)}
                  </Text>
                </View>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{sess.title}</Text>
                <View style={styles.metaRow}>
                  <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textMuted }]}>
                    {formatNumber(sess.planned_exercises.length)} exercises
                  </Text>
                  {sess.is_deload ? <Badge tone="cyan" label="Deload" /> : null}
                  {sess.readiness_adjusted ? (
                    <Badge tone="warning" label="Readiness Adjusted" />
                  ) : null}
                </View>
              </View>
              <ChevronRight size={18} color={palette.textMuted} />
            </Pressable>
          ))}
        </View>
      )}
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
  sessionCard: {
    minHeight: 56,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.xs + 2 },
});
