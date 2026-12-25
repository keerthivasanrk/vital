import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BarChart3, ChevronRight } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { WorkoutAnalyticsResponse } from "@/src/lib/api";
import {
  formatExerciseCategory,
  formatMuscleVolumeStatus,
  formatSkillTreeChain,
} from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const SKILL_CHAIN_ORDER = [
  "pushups",
  "pullups",
  "dips",
  "squat_pistol",
  "hinge_bridge",
  "core_hold",
  "handstand",
  "planche_lever",
] as const;

interface TrainAnalyticsCardProps {
  readonly analytics: WorkoutAnalyticsResponse | null;
  readonly onOpenSkillTrees: (chain?: string) => void;
}

export function TrainAnalyticsCard({ analytics, onOpenSkillTrees }: TrainAnalyticsCardProps) {
  const { palette } = useTheme();
  if (!analytics) return null;

  const volumeEntries = Object.entries(analytics.weekly_set_volume);
  const oneRmEntries = Object.values(analytics.estimated_1rms);

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.rowBetween}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {i18n.t("train.analyticsTitle")}
        </Text>
        <BarChart3 size={18} color={palette.accentLimeText} />
      </View>

      <View style={{ gap: SPACING.xs }}>
        <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
          {i18n.t("train.muscleVolume")} ({analytics.acsm_volume_guidance})
        </Text>
        {volumeEntries.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textMuted }]}>
            Complete sets this week to view ACSM 10–20 sets/wk volume per muscle group.
          </Text>
        ) : (
          volumeEntries.slice(0, 6).map(([muscle, info]) => (
            <View key={muscle} style={[styles.metricRow, { borderBottomColor: palette.divider }]}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
                {formatExerciseCategory(muscle)}
              </Text>
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                {formatNumber(info.sets)} sets · {info.recommended_range}
              </Text>
              <Badge
                tone={info.status === "optimal" ? "success" : info.status === "high" ? "warning" : "neutral"}
                label={formatMuscleVolumeStatus(info.status)}
              />
            </View>
          ))
        )}
      </View>

      {oneRmEntries.length > 0 ? (
        <View style={{ gap: SPACING.xs }}>
          <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
            {i18n.t("train.estimatedOneRm")}
          </Text>
          {oneRmEntries.slice(0, 4).map((entry) => (
            <View
              key={entry.exercise_name}
              style={[styles.metricRow, { borderBottomColor: palette.divider }]}
            >
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
                {entry.exercise_name}
              </Text>
              <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                {formatNumber(entry.estimated_1rm_kg, { decimals: 1 })} kg
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ gap: SPACING.xs }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
            {i18n.t("train.skillTrees")}
          </Text>
          <Pressable
            testID="open-skill-trees-btn"
            onPress={() => onOpenSkillTrees()}
            accessibilityRole="button"
            accessibilityLabel="Explore all Calisthenics Skill Ladders"
            style={styles.linkBtn}
          >
            <Text style={[TYPE.caption, { color: palette.accentCyan, fontWeight: "700" }]}>
              Explore All
            </Text>
            <ChevronRight size={14} color={palette.accentCyan} />
          </Pressable>
        </View>
        <View style={styles.skillGrid}>
          {SKILL_CHAIN_ORDER.map((chain) => {
            const tree = analytics.calisthenics_skill_trees[chain];
            const done = tree?.completed_count ?? 0;
            const total = tree?.total_rungs ?? 0;
            return (
              <Pressable
                key={chain}
                testID={`skill-tree-preview-${chain}`}
                onPress={() => onOpenSkillTrees(chain)}
                accessibilityRole="button"
                accessibilityLabel={`${formatSkillTreeChain(chain)} ${done} of ${total} rungs`}
                style={[
                  styles.skillPill,
                  { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
                ]}
              >
                <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "700" }]}>
                  {formatSkillTreeChain(chain)}
                </Text>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.accentCyan }]}>
                  {formatNumber(done)}/{formatNumber(total)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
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
  metricRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  linkBtn: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: SPACING.xs,
  },
  skillGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  skillPill: {
    minHeight: 44,
    minWidth: 136,
    flexGrow: 1,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.xs,
  },
});
