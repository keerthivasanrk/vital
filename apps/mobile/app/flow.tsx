import React, { useCallback } from "react";
import { ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Bell, Camera, ShieldAlert } from "lucide-react-native";
import { FlowBeverageCard } from "@/src/components/flow/FlowBeverageCard";
import { FlowBottleSheet } from "@/src/components/flow/FlowBottleSheet";
import { FlowQuickLogCard } from "@/src/components/flow/FlowQuickLogCard";
import { FlowRemindersSheet } from "@/src/components/flow/FlowRemindersSheet";
import { FlowTrendAndTimeline } from "@/src/components/flow/FlowTrendAndTimeline";
import { FlowWaveRing } from "@/src/components/flow/FlowWaveRing";
import { useFlowState } from "@/src/components/flow/useFlowState";
import { Banner } from "@/src/components/ui/Banner";
import { Chip } from "@/src/components/ui/Chip";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { getSwitchColors } from "@/src/components/ui/SettingsRow";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatHydrationMl } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { getAuraDomainTokens, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const POST_WORKOUT_MINUTES = [0, 30, 60, 90] as const;

export default function FlowScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stackHero = fontScale >= 1.5;
  const flowTokens = getAuraDomainTokens(palette.mode, "flow");
  const state = useFlowState();
  const { loadFlow } = state;

  useFocusEffect(
    useCallback(() => {
      void loadFlow();
    }, [loadFlow])
  );

  const effectiveMl = state.hydration?.effective_logged_ml ?? state.hydration?.logged_ml ?? 0;
  const targetMl = state.hydration?.target_ml ?? 2500;
  const remainingMl = state.hydration?.remaining_ml ?? Math.max(0, targetMl - effectiveMl);
  const switchColors = getSwitchColors(palette, flowTokens.accent);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom + 24, 40) }]}
    >
      {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={loadFlow} /> : null}

      <VitalSurface
        elevated
        style={{
          ...styles.hero,
          flexDirection: stackHero ? "column" : "row",
          alignItems: stackHero ? "stretch" : "center",
        }}
      >
        <View style={stackHero ? { alignSelf: "center" } : undefined}>
          <FlowWaveRing effectiveMl={effectiveMl} targetMl={targetMl} />
        </View>
        <View style={{ flex: 1, gap: SPACING.sm }}>
          <Text style={[TYPE.caption, { color: flowTokens.accent, fontWeight: "700" }]}>
            {i18n.t("flow.title").toUpperCase()}
          </Text>
          <Text style={[TYPE.h3, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatHydrationMl(remainingMl)} {i18n.t("flow.remainingToday")}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {state.hydration?.basis ?? "Personalized daily hydration guidance."}
          </Text>
          <View style={styles.heroButtons}>
            <VitalButton
              label={i18n.t("flow.proofSip")}
              variant="secondary"
              compact
              icon={<Camera size={16} color={flowTokens.accent} />}
              onPress={() =>
                router.push({ pathname: "/camera-verify", params: { activityType: "drinking_water" } })
              }
            />
            <VitalButton
              testID="flow-reminders-btn"
              label={i18n.t("flow.smartRemindersTitle")}
              variant="secondary"
              compact
              icon={<Bell size={16} color={flowTokens.accent} />}
              onPress={() => void state.openReminders()}
            />
          </View>
        </View>
      </VitalSurface>

      <FlowBeverageCard
        selectedBeverage={state.selectedBeverage}
        catalog={state.beverageCatalog}
        sodiumMg={state.hydration?.electrolytes_today?.sodium_mg ?? 0}
        potassiumMg={state.hydration?.electrolytes_today?.potassium_mg ?? 0}
        onSelectBeverage={state.setSelectedBeverage}
      />

      <FlowQuickLogCard
        selectedBeverage={state.selectedBeverage}
        presets={state.presets}
        busy={state.loggingBusy}
        onQuickAddMl={(ml) => void state.quickLog(ml)}
        onTapPreset={(preset) => void state.logPreset(preset)}
        onOpenAddBottle={() => {
          state.setEditingPreset(null);
          state.setBottleSheetOpen(true);
        }}
        onEditPreset={(preset) => {
          state.setEditingPreset(preset);
          state.setBottleSheetOpen(true);
        }}
      />

      <Banner
        testID="flow-eah-banner"
        tone="warning"
        title={i18n.t("flow.eahTitle")}
        message={state.hydration?.eah_caution_note ?? i18n.t("flow.eahBody")}
      />

      {state.hydration?.conservative_mode && (state.hydration.conservative_notes?.length ?? 0) > 0 ? (
        <Banner
          tone="safety"
          title="Conservative Fluid Guidance"
          message={state.hydration.conservative_notes!.join(" ")}
        />
      ) : null}

      <VitalSurface style={{ gap: SPACING.md }}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {i18n.t("flow.climateTitle")}
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              {i18n.t("flow.climateSubtitle")}
            </Text>
          </View>
          <Switch
            value={state.hotClimate}
            accessibilityLabel="Warm or humid climate hydration adjustment"
            onValueChange={state.setHotClimate}
            trackColor={switchColors.trackColor}
            thumbColor={switchColors.thumbColor}
            ios_backgroundColor={switchColors.ios_backgroundColor}
          />
        </View>
        <View style={{ gap: SPACING.xs }}>
          <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
            {i18n.t("flow.postWorkoutTitle")}
          </Text>
          <View style={styles.workoutChips}>
            {POST_WORKOUT_MINUTES.map((mins) => (
              <Chip
                key={mins}
                testID={`flow-exercise-min-${mins}`}
                domain="flow"
                selected={state.exerciseMinutes === mins}
                label={mins === 0 ? "Rest" : `${mins} min`}
                onPress={() => state.setExerciseMinutes(mins)}
              />
            ))}
          </View>
        </View>
      </VitalSurface>

      <FlowTrendAndTimeline
        targetMl={targetMl}
        history={state.history?.history ?? []}
        timeline={state.hydration?.timeline ?? []}
        deletingEntryId={state.deletingEntryId}
        onUndoEntry={(id) => void state.undoEntry(id)}
        onQuickAdd250={() => void state.quickLog(250)}
      />

      <VitalSurface style={styles.disclaimerRow}>
        <ShieldAlert size={18} color={palette.warningText} />
        <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>
          {state.hydration?.measurement_disclaimer ?? i18n.t("flow.disclaimer")}
        </Text>
      </VitalSurface>

      <FlowBottleSheet
        visible={state.bottleSheetOpen}
        editingPreset={state.editingPreset}
        defaultBeverage={state.selectedBeverage}
        busy={state.savingPreset}
        onClose={() => {
          state.setBottleSheetOpen(false);
          state.setEditingPreset(null);
        }}
        onSavePreset={(payload) => void state.saveBottle(payload)}
        onDeletePreset={(id) => void state.deleteBottle(id)}
        onLogCustomMl={(ml, bev) => void state.quickLog(ml, bev)}
      />

      <FlowRemindersSheet
        visible={state.remindersSheetOpen}
        loading={state.loadingReminders}
        reminders={state.reminders}
        onClose={() => state.setRemindersSheetOpen(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  hero: { gap: 16 },
  heroButtons: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  workoutChips: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  disclaimerRow: { flexDirection: "row", gap: 10, alignItems: "center" },
});
