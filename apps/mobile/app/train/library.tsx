import React, { useEffect } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { SkillTreesView } from "@/src/components/train/SkillTreesView";
import { useExerciseLibraryState } from "@/src/components/train/useExerciseLibraryState";
import { Badge } from "@/src/components/ui/Badge";
import { Chip } from "@/src/components/ui/Chip";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { ExerciseListItem } from "@/src/lib/api";
import {
  formatDifficulty,
  formatEquipmentLabel,
  formatExerciseCategory,
} from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const MODALITIES = [
  "all", "calisthenics", "gym", "home", "running",
  "cycling", "yoga", "walking", "mobility", "sports",
] as const;

const DIFFICULTIES = ["all", "beginner", "intermediate", "advanced"] as const;
const EQUIPMENT_FILTERS = [
  "all", "none", "barbell", "dumbbells",
  "pullup_bar", "resistance_band", "kettlebell", "mat",
] as const;

const ExerciseRowSeparator = () => <View style={styles.separator} />;

export default function ExerciseLibraryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; chain?: string }>();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const state = useExerciseLibraryState(params.tab);
  const { loadData } = state;

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const listHeader = (
    <View style={styles.headerBlock}>
      <SegmentedControl
        testID="library-mode-switch"
        value={state.activeTab}
        onChange={state.setActiveTab}
        options={[
          { value: "library", label: "Browse (300+)" },
          { value: "skills", label: "Skill Trees" },
        ]}
      />

      {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={() => void loadData()} /> : null}

      {state.activeTab === "skills" ? (
        state.loading && Object.keys(state.trees).length === 0 ? (
          <ActivityIndicator size="large" color={palette.accentCyan} />
        ) : (
          <SkillTreesView
            trees={state.trees}
            focusedChain={params.chain}
            onSelectExercise={(exId) => router.push(`/train/exercise/${exId}`)}
          />
        )
      ) : (
        <VitalSurface style={{ gap: SPACING.md }}>
          <VitalInput
            testID="library-search-input"
            placeholder="Search exercises, muscles, or skills..."
            value={state.query}
            onChangeText={state.setQuery}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {MODALITIES.map((item) => (
              <Chip
                key={item}
                testID={`lib-mod-${item}`}
                domain="train"
                selected={state.modality === item}
                label={item === "all" ? "All" : formatExerciseCategory(item)}
                onPress={() => state.setModality(item)}
              />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {DIFFICULTIES.map((item) => (
              <Chip
                key={item}
                testID={`lib-diff-${item}`}
                domain="flow"
                selected={state.difficulty === item}
                label={item === "all" ? "All Levels" : formatDifficulty(item)}
                onPress={() => state.setDifficulty(item)}
              />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {EQUIPMENT_FILTERS.map((item) => (
              <Chip
                key={item}
                testID={`lib-eq-${item}`}
                domain="vita"
                selected={state.equipment === item}
                label={item === "all" ? "Any Gear" : formatEquipmentLabel(item)}
                onPress={() => state.setEquipment(item)}
              />
            ))}
          </ScrollView>
        </VitalSurface>
      )}
    </View>
  );

  const emptyNode =
    state.activeTab === "skills" ? null : state.loading && state.exercises.length === 0 ? (
      <ActivityIndicator size="large" color={palette.accentLimeText} />
    ) : (
      <EmptyState
        title="No matching exercises"
        description="Clear one of your filters or search for a different movement."
        actionLabel="Reset Filters"
        onAction={state.resetFilters}
      />
    );

  return (
    <FlashList<ExerciseListItem>
      testID="library-flash-list"
      style={{ flex: 1, backgroundColor: palette.background }}
      data={state.activeTab === "skills" ? [] : state.exercises}
      keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: SPACING.xl,
        paddingBottom: Math.max(insets.bottom + 24, 40),
      }}
      ItemSeparatorComponent={ExerciseRowSeparator}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={emptyNode}
      refreshControl={
        <RefreshControl
          refreshing={state.loading && state.exercises.length > 0}
          onRefresh={() => void loadData()}
          tintColor={palette.accentLimeText}
        />
      }
      renderItem={({ item: ex }) => (
        <Pressable
          testID={`exercise-row-${ex.id}`}
          onPress={() => router.push(`/train/exercise/${ex.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`Open ${ex.name} guide`}
          style={({ pressed }) => [
            styles.exCard,
            {
              backgroundColor: palette.surface,
              borderColor: palette.borderSubtle,
              opacity: pressed ? 0.84 : 1,
            },
          ]}
        >
          <View style={{ flex: 1, minWidth: 160, gap: 4 }}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{ex.name}</Text>
            <View style={styles.metaRow}>
              <Badge tone="neutral" label={formatExerciseCategory(ex.category)} />
              <Badge tone="cyan" label={formatDifficulty(ex.difficulty)} />
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                {formatNumber(ex.suggested_sets)} × {ex.suggested_reps}
              </Text>
            </View>
          </View>
          <ChevronRight size={18} color={palette.textMuted} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  headerBlock: { gap: SPACING.lg, marginBottom: SPACING.lg },
  chipRow: { flexDirection: "row", gap: SPACING.sm, paddingVertical: 2 },
  separator: { height: SPACING.sm },
  exCard: {
    minHeight: 60,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.xs + 2 },
});
