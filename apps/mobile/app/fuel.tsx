import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { FuelHeroCard } from "@/src/components/fuel/FuelHeroCard";
import { FuelMealEditorTab } from "@/src/components/fuel/FuelMealEditorTab";
import { FuelHistoryTab, FuelMicrosTab } from "@/src/components/fuel/FuelMicrosHistoryTabs";
import { FuelOverviewTab } from "@/src/components/fuel/FuelOverviewTab";
import { useFuelState } from "@/src/components/fuel/useFuelState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const FUEL_TABS = [
  { id: "overview", label: "Overview" },
  { id: "micros", label: "Vitamins & Minerals" },
  { id: "meals", label: "Editor & Search" },
  { id: "history", label: "History" },
] as const;

type FuelTabId = (typeof FUEL_TABS)[number]["id"];

export default function FuelDashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const [tab, setTab] = useState<FuelTabId>("overview");
  const state = useFuelState();
  const { loadFuel } = state;

  useFocusEffect(
    useCallback(() => {
      void loadFuel();
    }, [loadFuel])
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: Math.max(insets.bottom + 24, 40) },
      ]}
    >
      <FuelHeroCard
        summary={state.summary}
        onScanFood={() =>
          router.push({ pathname: "/camera-verify", params: { activityType: "eating_lunch" } })
        }
        onOpenTargets={() => state.setShowCustomizeTargets(true)}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {FUEL_TABS.map((t) => {
          const active = tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTab(t.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${t.label} tab`}
              style={[
                styles.tabPill,
                { backgroundColor: active ? palette.accentLime : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: active ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {state.errorMsg ? <ErrorBanner message={state.errorMsg} onRetry={state.loadFuel} /> : null}
      {state.statusMsg ? (
        <Text style={[TYPE.secondary, { color: palette.success }]}>{state.statusMsg}</Text>
      ) : null}

      {tab === "overview" ? (
        <FuelOverviewTab
          summary={state.summary}
          recs={state.recs}
          onOpenEditor={() => setTab("meals")}
        />
      ) : null}
      {tab === "micros" ? (
        <FuelMicrosTab summary={state.summary} onOpenEditor={() => setTab("meals")} />
      ) : null}
      {tab === "meals" ? (
        <FuelMealEditorTab
          query={state.query}
          onChangeQuery={(val) => {
            state.setQuery(val);
            if (!val.trim()) state.setSearchExecuted(false);
          }}
          onSearch={() => void state.runSearch()}
          searchExecuted={state.searchExecuted}
          searchResults={state.searchResults}
          draftItems={state.draftItems}
          mealType={state.mealType}
          onSelectMealType={state.setMealType}
          richness={state.richness}
          onSelectRichness={state.setRichness}
          saving={state.savingMeal}
          onAddIngredient={state.addIngredientToDraft}
          onAdjustWeight={state.adjustDraftWeight}
          onRemoveIngredient={(idx) =>
            state.setDraftItems((prev) => prev.filter((_, i) => i !== idx))
          }
          onSaveMeal={() => void state.saveDraftMeal()}
        />
      ) : null}
      {tab === "history" ? (
        <FuelHistoryTab history={state.history} onOpenEditor={() => setTab("meals")} />
      ) : null}

      <VitalBottomSheet
        visible={state.showCustomizeTargets}
        onClose={() => state.setShowCustomizeTargets(false)}
        title="Customise Daily Fuel Targets"
        subtitle="Deterministic safety floors prevent unsafe deficits"
      >
        <VitalInput
          label="Daily Calories (kcal)"
          value={state.customKcal}
          onChangeText={state.setCustomKcal}
          keyboardType="numeric"
        />
        <VitalInput
          label="Protein Target (g)"
          value={state.customProtein}
          onChangeText={state.setCustomProtein}
          keyboardType="numeric"
        />
        <VitalButton
          label="Save Targets"
          loading={state.savingTargets}
          onPress={() => void state.saveCustomTargets()}
        />
      </VitalBottomSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
  tabRow: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  tabPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
});
