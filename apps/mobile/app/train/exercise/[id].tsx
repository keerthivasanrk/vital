import React, { useEffect } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AlertTriangle, CheckCircle2, ChevronRight, ShieldAlert } from "lucide-react-native";
import { ExercisePoseDiagram } from "@/src/components/train/ExercisePoseDiagram";
import { useExerciseDetailState } from "@/src/components/train/useExerciseDetailState";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import {
  formatDifficulty,
  formatEquipmentLabel,
  formatExerciseCategory,
} from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const exerciseId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const { detail, loading, errorMsg, loadDetail } = useExerciseDetailState(exerciseId);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading && !detail) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.accentLimeText} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: Math.max(insets.bottom + 24, 40) },
      ]}
    >
      {errorMsg ? <ErrorBanner message={errorMsg} onRetry={() => void loadDetail()} /> : null}

      {!detail ? (
        <EmptyState
          title="Exercise not found"
          description="Return to the Exercise Library to browse movements."
          actionLabel="Back to Library"
          onAction={() => router.back()}
        />
      ) : (
        <>
          <VitalSurface elevated style={{ gap: SPACING.sm }}>
            <Text style={[TYPE.h2, { color: palette.textPrimary }]}>{detail.name}</Text>
            <View style={styles.wrapRow}>
              <Badge tone="lime" label={formatExerciseCategory(detail.category)} />
              <Badge tone="cyan" label={formatDifficulty(detail.difficulty)} />
              {detail.equipment.map((eq) => (
                <Badge key={eq} tone="neutral" label={formatEquipmentLabel(eq)} />
              ))}
            </View>
            <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textSecondary }]}>
              Suggested: {formatNumber(detail.suggested_sets)} sets × {detail.suggested_reps} · Rest{" "}
              {formatNumber(detail.rest_seconds)} s
            </Text>
            <Text style={[TYPE.body, { color: palette.textPrimary }]}>{detail.instructions}</Text>
          </VitalSurface>

          <ExercisePoseDiagram poseKey={detail.pose_key} exerciseName={detail.name} />

          <VitalSurface style={{ gap: SPACING.sm }}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Setup Cues</Text>
            {detail.setup_cues.map((cue, idx) => (
              <View key={`cue-${idx}`} style={styles.listRow}>
                <CheckCircle2 size={16} color={palette.accentLimeText} />
                <Text style={[TYPE.body, { color: palette.textPrimary, flex: 1 }]}>{cue}</Text>
              </View>
            ))}
          </VitalSurface>

          <VitalSurface style={{ gap: SPACING.sm }}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Common Mistakes</Text>
            {detail.common_mistakes.map((mistake, idx) => (
              <View key={`mistake-${idx}`} style={styles.listRow}>
                <AlertTriangle size={16} color={palette.warningText} />
                <Text style={[TYPE.body, { color: palette.textSecondary, flex: 1 }]}>{mistake}</Text>
              </View>
            ))}
          </VitalSurface>

          {detail.contraindications.length > 0 ? (
            <VitalSurface style={{ gap: SPACING.sm }}>
              <View style={styles.listRow}>
                <ShieldAlert size={16} color={palette.errorText} />
                <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Contraindications</Text>
              </View>
              <View style={styles.wrapRow}>
                {detail.contraindications.map((item, idx) => (
                  <Badge key={`contra-${idx}`} tone="warning" label={item} />
                ))}
              </View>
            </VitalSurface>
          ) : null}

          {detail.progression_siblings.length > 0 ? (
            <VitalSurface style={{ gap: SPACING.sm }}>
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
                Regression &amp; Progression Ladder
              </Text>
              {detail.progression_siblings.map((sib) => {
                const isCurrent = sib.id === detail.id;
                return (
                  <Pressable
                    key={sib.id}
                    testID={`sibling-rung-${sib.id}`}
                    onPress={() => router.push(`/train/exercise/${sib.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${sib.name} progression rung`}
                    style={[
                      styles.navRow,
                      {
                        backgroundColor: isCurrent ? palette.accentLimeSoft : palette.surfaceElevated,
                        borderColor: isCurrent ? palette.accentLimeText : palette.borderSubtle,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                        Step {formatNumber(sib.progression_order)} · {sib.name}
                      </Text>
                      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                        {formatDifficulty(sib.difficulty)}
                      </Text>
                    </View>
                    <ChevronRight size={16} color={palette.textMuted} />
                  </Pressable>
                );
              })}
            </VitalSurface>
          ) : null}

          {detail.alternative_exercises.length > 0 ? (
            <VitalSurface style={{ gap: SPACING.sm }}>
              <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Alternative Movements</Text>
              {detail.alternative_exercises.map((alt) => (
                <Pressable
                  key={alt.id}
                  testID={`alt-ex-${alt.id}`}
                  onPress={() => router.push(`/train/exercise/${alt.id}`)}
                  accessibilityRole="button"
                  style={[
                    styles.navRow,
                    { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{alt.name}</Text>
                    <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                      {formatExerciseCategory(alt.category)} · {formatDifficulty(alt.difficulty)}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={palette.textMuted} />
                </Pressable>
              ))}
            </VitalSurface>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs + 2 },
  listRow: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.sm },
  navRow: {
    minHeight: 50,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
});
