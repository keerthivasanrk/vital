import React, { useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { FuelHeroCard } from "@/src/components/fuel/FuelHeroCard";
import { FuelHomeSheets } from "@/src/components/fuel/FuelHomeSheets";
import { FuelMealEditorTab } from "@/src/components/fuel/FuelMealEditorTab";
import { FuelHistoryTab, FuelMicrosTab } from "@/src/components/fuel/FuelMicrosHistoryTabs";
import { FuelOverviewTab } from "@/src/components/fuel/FuelOverviewTab";
import { FuelQuickActionsBar } from "@/src/components/fuel/FuelQuickActionsBar";
import type { FuelTabId } from "@/src/components/fuel/fuelTypes";
import { useFuelDashboardController } from "@/src/components/fuel/useFuelDashboardController";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const FUEL_TABS: readonly { readonly id: FuelTabId; readonly label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "builder", label: "Meal Builder" },
  { id: "micros", label: "24 Nutrients" },
  { id: "history", label: "History" },
];

export default function FuelDashboardScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const ctrl = useFuelDashboardController(params.tab);
  const { fuel, builder, quickTools, settingsTools, handleFocus } = ctrl;

  useFocusEffect(
    useCallback(() => {
      handleFocus();
    }, [handleFocus])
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
        summary={fuel.summary}
        auraPlan={fuel.auraPlan}
        noNumbersMode={fuel.noNumbersMode}
        targetMode={fuel.targetMode}
        onScanFood={() =>
          router.push({ pathname: "/camera-verify", params: { activityType: "eating_lunch" } })
        }
        onOpenTargets={() => ctrl.setActiveSheet("targets")}
      />

      <FuelQuickActionsBar
        copyingYesterday={quickTools.copyingYesterday}
        onOpenVoice={() => ctrl.setActiveSheet("voice")}
        onOpenBarcode={() => ctrl.setActiveSheet("barcode")}
        onOpenNextMeal={() => {
          ctrl.setActiveSheet("next_meal");
          void quickTools.loadNextMeal();
        }}
        onCopyYesterday={() => void quickTools.runCopyYesterday()}
        onOpenNutrients={() => router.push("/fuel/nutrients")}
        onOpenPlan={() => router.push("/fuel/plan")}
        onOpenUtensils={() => ctrl.setActiveSheet("utensils")}
        onOpenCustomFood={() => ctrl.setActiveSheet("custom_food")}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {FUEL_TABS.map((t) => {
          const active = ctrl.tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => ctrl.setTab(t.id)}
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

      {fuel.errorMsg ? <ErrorBanner message={fuel.errorMsg} onRetry={fuel.loadFuel} /> : null}
      {fuel.statusMsg ? (
        <Text style={[TYPE.secondary, { color: palette.successText }]}>{fuel.statusMsg}</Text>
      ) : null}

      {ctrl.tab === "overview" ? (
        <FuelOverviewTab
          summary={fuel.summary}
          recs={fuel.recs}
          noNumbersMode={fuel.noNumbersMode}
          conservativeMode={Boolean(fuel.auraPlan?.conservative_mode)}
          onOpenEditor={() => ctrl.setTab("builder")}
          onOpenMeal={(mealId) => router.push(`/fuel/meal/${mealId}`)}
          onOpenNextMeal={() => {
            ctrl.setActiveSheet("next_meal");
            void quickTools.loadNextMeal();
          }}
        />
      ) : null}

      {ctrl.tab === "micros" ? (
        <FuelMicrosTab
          summary={fuel.summary}
          noNumbersMode={fuel.noNumbersMode}
          onOpenEditor={() => ctrl.setTab("builder")}
          onOpenFullNutrients={() => router.push("/fuel/nutrients")}
        />
      ) : null}

      {ctrl.tab === "builder" ? (
        <FuelMealEditorTab
          query={builder.query}
          onChangeQuery={(val) => {
            builder.setQuery(val);
            if (!val.trim()) builder.setOnlineExecuted(false);
          }}
          onSearchOnline={() => void builder.runOnlineSearch()}
          onlineSearching={builder.onlineSearching}
          onlineExecuted={builder.onlineExecuted}
          dietaryFilter={builder.dietaryFilter}
          onSelectDietaryFilter={builder.setDietaryFilter}
          offlineCatalogCount={fuel.offlineCatalog?.foods.length ?? 0}
          searchResults={builder.searchResults}
          draftItems={builder.draftItems}
          draftTotals={builder.draftTotals}
          mealType={builder.mealType}
          onSelectMealType={builder.setMealType}
          richness={builder.richness}
          onSelectRichness={builder.setRichness}
          sharedServings={builder.sharedServings}
          onChangeSharedServings={builder.setSharedServings}
          consumedFraction={builder.consumedFraction}
          onChangeConsumedFraction={builder.setConsumedFraction}
          isFastingDay={builder.isFastingDay}
          onToggleFastingDay={builder.setIsFastingDay}
          noNumbersMode={fuel.noNumbersMode}
          saving={builder.savingMeal}
          onAddIngredient={(f) => builder.addFoodToDraft(f)}
          onSelectUnit={builder.updateDraftItemUnit}
          onAdjustAmount={builder.adjustDraftItemAmount}
          onAdjustOil={builder.adjustDraftItemOil}
          onRemoveIngredient={builder.removeDraftItem}
          onSaveMeal={() => void builder.saveDraftMeal()}
          onReportFoodError={(id, name) => {
            settingsTools.setReportTarget({ id, name });
            ctrl.setActiveSheet("report_error");
          }}
          onOpenCustomFood={() => ctrl.setActiveSheet("custom_food")}
          onOpenUtensils={() => ctrl.setActiveSheet("utensils")}
        />
      ) : null}

      {ctrl.tab === "history" ? (
        <FuelHistoryTab
          history={fuel.history}
          noNumbersMode={fuel.noNumbersMode}
          onOpenEditor={() => ctrl.setTab("builder")}
        />
      ) : null}

      <FuelHomeSheets
        activeSheet={ctrl.activeSheet}
        onClose={() => ctrl.setActiveSheet(null)}
        targetMode={fuel.targetMode}
        noNumbersMode={fuel.noNumbersMode}
        conservativeMode={Boolean(fuel.auraPlan?.conservative_mode)}
        quickTools={quickTools}
        settingsTools={{
          ...settingsTools,
          prefillCustomFoodFromOcr: (ocr) => {
            settingsTools.prefillCustomFoodFromOcr(ocr);
            ctrl.setActiveSheet("custom_food");
          },
        }}
        onCustomFoodSaved={(created) => {
          builder.addFoodToDraft(created);
          ctrl.setActiveSheet(null);
          ctrl.setTab("builder");
        }}
      />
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
