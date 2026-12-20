import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeftRight, Camera, CheckCircle2, Dumbbell, Plus, Trophy } from "lucide-react-native";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const STYLES = ["calisthenics", "gym", "home", "cardio", "yoga"] as const;

export default function TrainScreen() {
  const router = useRouter();
  const { palette } = useTheme();

  const [session, setSession] = useState<{
    id: string;
    title: string;
    training_style: string;
    status: string;
    planned_exercises: Array<{ name: string; sets: number; reps: string; alternatives?: string[] }>;
  } | null>(null);
  const [exercises, setExercises] = useState<
    Array<{ id: string; name: string; category: string; muscle_groups: string[]; difficulty: string; suggested_sets: number; suggested_reps: string; alternatives: string[] }>
  >([]);
  const [prs, setPrs] = useState<Array<{ id: string; exercise_name: string; value: number }>>([]);
  const [selectedStyle, setSelectedStyle] = useState<string>("calisthenics");
  const [libraryCat, setLibraryCat] = useState<string>("calisthenics");

  const [logExName, setLogExName] = useState<string | null>(null);
  const [logReps, setLogReps] = useState("10");
  const [logWeight, setLogWeight] = useState("60");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTrain = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [wRes, exRes, prRes] = await Promise.all([
        vitalClient.getTodayWorkout(),
        vitalClient.getExercises(libraryCat),
        vitalClient.getPersonalRecords(),
      ]);
      setSession(wRes.session);
      setExercises(exRes);
      setPrs(prRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load training data.");
    }
  }, [libraryCat]);

  useFocusEffect(
    useCallback(() => {
      loadTrain();
    }, [loadTrain])
  );

  async function generatePlan(style: string) {
    setErrorMsg(null);
    setSelectedStyle(style);
    try {
      await vitalClient.generateWorkout({ training_style: style, weekly_days: 4 });
      setStatusMsg(`Generated ${style.toUpperCase()} training plan.`);
      await loadTrain();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate workout plan.");
    }
  }

  async function replaceExercise(index: number, newName: string) {
    if (!session) return;
    setErrorMsg(null);
    try {
      const next = session.planned_exercises.map((ex, i) =>
        i === index ? { ...ex, name: newName } : ex
      );
      await vitalClient.updateWorkoutSession(session.id, { planned_exercises: next });
      setStatusMsg(`Swapped exercise to ${newName}.`);
      await loadTrain();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not swap exercise.");
    }
  }

  async function logSetForExercise() {
    if (!session || !logExName) return;
    setErrorMsg(null);
    try {
      await vitalClient.updateWorkoutSession(session.id, {
        status: "in_progress",
        sets: [
          {
            exercise_name: logExName,
            set_number: 1,
            reps: parseInt(logReps, 10) || 8,
            weight_kg: parseFloat(logWeight) || 0,
          },
        ],
      });
      setLogExName(null);
      setStatusMsg(`Logged set for ${logExName}.`);
      await loadTrain();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not log set.");
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={styles.scroll}
    >
      {/* Training Style Selector */}
      <VitalSurface elevated style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Generate Programme</Text>
          <Dumbbell size={18} color={palette.accentLime} />
        </View>
        <View style={styles.chipRow}>
          {STYLES.map((st) => (
            <Pressable
              key={st}
              onPress={() => generatePlan(st)}
              accessibilityRole="button"
              accessibilityLabel={`Generate ${st} training plan`}
              style={[
                styles.chip,
                {
                  backgroundColor: selectedStyle === st ? palette.accentLime : palette.surface,
                  borderColor: palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: selectedStyle === st ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {st.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
      </VitalSurface>

      {errorMsg ? (
        <VitalSurface style={{ borderColor: palette.error, borderWidth: 1 }}>
          <Text style={[TYPE.secondary, { color: palette.error }]}>{errorMsg}</Text>
        </VitalSurface>
      ) : null}
      {statusMsg ? (
        <Text style={[TYPE.secondary, { color: palette.success }]}>{statusMsg}</Text>
      ) : null}

      {/* Today's Session (Editable) */}
      <VitalSurface style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[TYPE.caption, { color: palette.accentAI }]}>
              {session ? `${session.training_style.toUpperCase()} · ${session.status.toUpperCase()}` : "NO SESSION"}
            </Text>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
              {session ? session.title : "Select a training style above"}
            </Text>
          </View>
          <VitalButton
            label="Verify"
            compact
            icon={<Camera size={15} color={palette.accentLimeInk} />}
            onPress={() =>
              router.push({ pathname: "/camera-verify", params: { activityType: "gym" } })
            }
          />
        </View>

        {session?.planned_exercises.map((ex, idx) => (
          <View key={`${ex.name}-${idx}`} style={[styles.exRow, { borderColor: palette.divider }]}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{ex.name}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {ex.sets} sets × {ex.reps}
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {ex.alternatives && ex.alternatives[0] ? (
                <Pressable
                  onPress={() => replaceExercise(idx, ex.alternatives![0])}
                  accessibilityRole="button"
                  accessibilityLabel={`Swap ${ex.name} with ${ex.alternatives[0]}`}
                  style={[styles.smallBtn, { backgroundColor: palette.surfaceElevated }]}
                >
                  <ArrowLeftRight size={14} color={palette.accentCyan} />
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setLogExName(ex.name)}
                accessibilityRole="button"
                accessibilityLabel={`Log set for ${ex.name}`}
                style={[styles.smallBtn, { backgroundColor: palette.accentLimeSoft }]}
              >
                <Plus size={14} color={palette.accentLime} />
              </Pressable>
            </View>
          </View>
        ))}

        {session ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <VitalButton
                label="Switch to Home"
                variant="secondary"
                compact
                style={{ flex: 1 }}
                onPress={async () => {
                  setErrorMsg(null);
                  try {
                    await vitalClient.updateWorkoutSession(session.id, { switch_to_home: true });
                    await loadTrain();
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : "Could not switch session to home.");
                  }
                }}
              />
              <VitalButton
                label="Mark Completed"
                compact
                icon={<CheckCircle2 size={15} color={palette.accentLimeInk} />}
                style={{ flex: 1 }}
                onPress={async () => {
                  setErrorMsg(null);
                  try {
                    await vitalClient.updateWorkoutSession(session.id, { status: "completed" });
                    setStatusMsg(
                      "Workout marked completed. To earn VITAL XP, tap Verify above for live camera verification."
                    );
                    await loadTrain();
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : "Could not mark workout completed.");
                  }
                }}
              />
            </View>
            <Text style={[TYPE.caption, { color: palette.textMuted }]}>
              XP requires live camera verification via Verify.
            </Text>
          </View>
        ) : null}
      </VitalSurface>

      {/* Exercise Library & Calisthenics Skill Progressions */}
      <VitalSurface style={{ gap: SPACING.md }}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Exercise Library &amp; Progressions</Text>
        <View style={styles.chipRow}>
          {STYLES.map((c) => (
            <Pressable
              key={c}
              onPress={() => setLibraryCat(c)}
              accessibilityRole="button"
              accessibilityLabel={`Filter exercises by ${c}`}
              style={[
                styles.chip,
                {
                  backgroundColor: libraryCat === c ? palette.accentCyanSoft : palette.surfaceElevated,
                  borderColor: libraryCat === c ? palette.accentCyan : palette.borderSubtle,
                },
              ]}
            >
              <Text style={[TYPE.caption, { color: libraryCat === c ? palette.accentCyan : palette.textPrimary }]}>
                {c}
              </Text>
            </Pressable>
          ))}
        </View>
        {exercises.slice(0, 8).map((e) => (
          <View key={e.id} style={[styles.exRow, { borderColor: palette.divider }]}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{e.name}</Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {e.difficulty} · {e.muscle_groups.join(", ")} · {e.suggested_sets}×{e.suggested_reps}
              </Text>
            </View>
          </View>
        ))}
      </VitalSurface>

      {/* Personal Records */}
      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Personal Records</Text>
          <Trophy size={18} color={palette.accentLime} />
        </View>
        {prs.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Tap + on any exercise above to log sets and unlock personal records.
          </Text>
        ) : (
          prs.slice(0, 6).map((p) => (
            <View key={p.id} style={styles.rowBetween}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{p.exercise_name}</Text>
              <Text style={[TYPE.bodyStrong, { color: palette.accentLime }]}>{p.value} kg</Text>
            </View>
          ))
        )}
      </VitalSurface>

      <VitalBottomSheet
        visible={Boolean(logExName)}
        onClose={() => setLogExName(null)}
        title={`Log Set · ${logExName ?? ""}`}
      >
        <VitalInput label="Repetitions" value={logReps} onChangeText={setLogReps} keyboardType="numeric" />
        <VitalInput label="Weight (kg, 0 for bodyweight)" value={logWeight} onChangeText={setLogWeight} keyboardType="numeric" />
        <VitalButton label="Save Set" onPress={logSetForExercise} />
      </VitalBottomSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg, paddingBottom: 40 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  exRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  smallBtn: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
