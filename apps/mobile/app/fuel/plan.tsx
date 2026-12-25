import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { FuelCleanPlateCard } from "@/src/components/fuel/FuelCleanPlateCard";
import { FuelMealSwapSheet } from "@/src/components/fuel/FuelMealSwapSheet";
import { FuelPlanDaySection } from "@/src/components/fuel/FuelPlanDaySection";
import { FuelPlanGenerateSheet } from "@/src/components/fuel/FuelPlanGenerateSheet";
import { FuelShoppingListCard } from "@/src/components/fuel/FuelShoppingListCard";
import { FuelSupplementFastingCard } from "@/src/components/fuel/FuelSupplementFastingCard";
import { FuelSupplementFastingSheet } from "@/src/components/fuel/FuelSupplementFastingSheet";
import { useFuelPlanState } from "@/src/components/fuel/useFuelPlanState";
import { SecondaryButton } from "@/src/components/ui/Button";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export default function FuelPlanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const state = useFuelPlanState();
  const { loadAll } = state;

  const [showGenerateSheet, setShowGenerateSheet] = useState(false);
  const [showSuppFastingSheet, setShowSuppFastingSheet] = useState(false);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (state.loading && !state.plan && !state.cleanPlate) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator color={palette.accentLimeText} size="large" />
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
      {state.errorMsg ? (
        <ErrorBanner message={state.errorMsg} onRetry={() => void loadAll()} />
      ) : null}
      {state.statusMsg ? (
        <Text style={[TYPE.secondary, { color: palette.successText }]}>{state.statusMsg}</Text>
      ) : null}

      <FuelPlanDaySection
        plan={state.plan}
        selectedDay={state.selectedDay}
        noNumbersMode={state.noNumbersMode}
        onSelectDay={state.setSelectedDay}
        onOpenGenerate={() => setShowGenerateSheet(true)}
        onOpenSwap={state.setSwapTarget}
      />

      <FuelShoppingListCard
        shoppingList={state.plan?.shopping_list}
        expanded={state.showShoppingList}
        onToggle={() => state.setShowShoppingList((prev) => !prev)}
      />

      <FuelCleanPlateCard
        status={state.cleanPlate}
        loading={state.loggingCleanPlate}
        onMarkToday={() => void state.checkInCleanPlate()}
      />

      <FuelSupplementFastingCard
        data={state.suppFasting}
        noNumbersMode={state.noNumbersMode}
        onOpenSheet={() => setShowSuppFastingSheet(true)}
      />

      <SecondaryButton label="Back to FUEL" onPress={() => router.back()} />

      <FuelPlanGenerateSheet
        visible={showGenerateSheet}
        loading={state.generating}
        initialDietary={state.plan?.dietary_pattern}
        initialBudget={state.plan?.budget_inr_per_day}
        initialMaxPrep={state.plan?.max_prep_minutes}
        onGenerate={(input) => {
          void state.generatePlan(input).then((ok) => {
            if (ok) setShowGenerateSheet(false);
          });
        }}
        onClose={() => setShowGenerateSheet(false)}
      />

      <FuelMealSwapSheet
        targetItem={state.swapTarget}
        results={state.swapResults}
        searching={state.searchingSwap}
        swapping={state.swapping}
        noNumbersMode={state.noNumbersMode}
        onSearch={state.searchSwapFoods}
        onSwap={(payload) => {
          void state.performSwap(payload);
        }}
        onClose={() => state.setSwapTarget(null)}
      />

      <FuelSupplementFastingSheet
        visible={showSuppFastingSheet}
        submitting={state.loggingEntry}
        onSubmit={state.logEntry}
        onClose={() => setShowSuppFastingSheet(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: SPACING.xl, gap: SPACING.lg },
});
