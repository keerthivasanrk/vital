import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CheckCircle2, ChevronRight, Lock, Unlock } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { SkillTreeChain } from "@/src/lib/api";
import { formatDifficulty, formatSkillTreeChain } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface SkillTreesViewProps {
  readonly trees: Readonly<Record<string, SkillTreeChain>>;
  readonly focusedChain?: string;
  readonly onSelectExercise: (exerciseId: string) => void;
}

export function SkillTreesView({
  trees,
  focusedChain,
  onSelectExercise,
}: SkillTreesViewProps) {
  const { palette } = useTheme();
  const chains = Object.values(trees);

  if (chains.length === 0) {
    return (
      <EmptyState
        title="Skill ladders loading"
        description="Log a bodyweight session or open any calisthenics exercise to track your rung progression."
        accent="cyan"
      />
    );
  }

  const ordered = focusedChain
    ? [...chains].sort((a, b) => (a.chain === focusedChain ? -1 : b.chain === focusedChain ? 1 : 0))
    : chains;

  return (
    <View style={{ gap: SPACING.md }}>
      {ordered.map((tree) => (
        <VitalSurface
          key={tree.chain}
          testID={`skill-chain-${tree.chain}`}
          style={{
            gap: SPACING.sm,
            borderColor: focusedChain === tree.chain ? palette.accentCyan : palette.borderSubtle,
          }}
        >
          <View style={styles.rowBetween}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
              {formatSkillTreeChain(tree.chain)}
            </Text>
            <Badge
              tone={tree.completed_count > 0 ? "lime" : "neutral"}
              label={`${formatNumber(tree.completed_count)} / ${formatNumber(tree.total_rungs)} rungs`}
            />
          </View>

          {tree.rungs.map((rung) => (
            <Pressable
              key={rung.exercise_id}
              testID={`skill-rung-${rung.exercise_id}`}
              onPress={() => onSelectExercise(rung.exercise_id)}
              accessibilityRole="button"
              accessibilityLabel={`${rung.name} rung ${rung.progression_order}`}
              style={({ pressed }) => [
                styles.rungRow,
                {
                  backgroundColor: palette.surfaceElevated,
                  borderColor: rung.completed ? palette.accentLimeText : palette.borderSubtle,
                  opacity: pressed ? 0.84 : rung.unlocked || rung.completed ? 1 : 0.72,
                },
              ]}
            >
              <View style={styles.rungIcon}>
                {rung.completed ? (
                  <CheckCircle2 size={18} color={palette.accentLimeText} />
                ) : rung.unlocked ? (
                  <Unlock size={18} color={palette.accentCyan} />
                ) : (
                  <Lock size={18} color={palette.textMuted} />
                )}
              </View>
              <View style={{ flex: 1, minWidth: 150, gap: 2 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                  Rung {formatNumber(rung.progression_order)} · {rung.name}
                </Text>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                  {formatDifficulty(rung.difficulty)} · {rung.suggested_reps}
                  {rung.best_reps > 0 ? ` · Best ${formatNumber(rung.best_reps)} reps` : ""}
                  {rung.best_hold_seconds > 0
                    ? ` · Best ${formatNumber(rung.best_hold_seconds)} s`
                    : ""}
                </Text>
              </View>
              <ChevronRight size={16} color={palette.textMuted} />
            </Pressable>
          ))}
        </VitalSurface>
      ))}
    </View>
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
  rungRow: {
    minHeight: 52,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  rungIcon: { width: 24, alignItems: "center" },
});
