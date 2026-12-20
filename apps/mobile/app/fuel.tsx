import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Camera, Minus, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react-native";
import { NutrientBar } from "@/src/components/ui/NutrientBar";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { FoodItem, NutritionSummary, vitalClient } from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function FuelDashboardScreen() {
  const router = useRouter();
  const { palette } = useTheme();

  const [tab, setTab] = useState<"overview" | "micros" | "meals" | "history">("overview");
  const [summary, setSummary] = useState<NutritionSummary | null>(null);
  const [history, setHistory] = useState<Array<{ date: string; calories: number; protein_g: number }>>([]);
  const [recs, setRecs] = useState<Array<{ title: string; protein_g: number; calories: number; prep_minutes: number }>>([]);

  // Search & Ingredient Editor state
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<FoodItem[]>([]);
  const [draftItems, setDraftItems] = useState<
    Array<{
      food_id: string;
      display_name: string;
      quantity_g: number;
      kcal_per_100g: number;
      protein_per_100g: number;
      fat_per_100g: number;
    }>
  >([]);
  const [mealType, setMealType] = useState<"breakfast" | "lunch" | "snack" | "dinner">("lunch");
  const [richness, setRichness] = useState<"home_light" | "standard" | "restaurant_rich">("standard");
  const [showCustomizeTargets, setShowCustomizeTargets] = useState(false);
  const [customKcal, setCustomKcal] = useState("2200");
  const [customProtein, setCustomProtein] = useState("130");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFuel = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [sumRes, histRes, recRes] = await Promise.all([
        vitalClient.getNutritionSummary(),
        vitalClient.getNutritionHistory(7),
        vitalClient.getMealRecommendations(),
      ]);
      setSummary(sumRes);
      setHistory(histRes.history);
      setRecs(recRes.suggestions);
      setCustomKcal(String(sumRes.targets.calories));
      setCustomProtein(String(sumRes.targets.protein_g));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Fuel dashboard.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadFuel();
    }, [loadFuel])
  );

  async function runSearch() {
    setErrorMsg(null);
    try {
      const res = await vitalClient.searchFoods(query);
      setSearchResults(res.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Food search failed.");
    }
  }

  function addIngredientToDraft(food: FoodItem) {
    setDraftItems((prev) => [
      ...prev,
      {
        food_id: food.id,
        display_name: food.canonical_name,
        quantity_g: food.default_serving_g,
        kcal_per_100g: food.calories_per_100g,
        protein_per_100g: food.protein_g_per_100g,
        fat_per_100g: food.fat_g_per_100g ?? 0,
      },
    ]);
  }

  function adjustDraftWeight(idx: number, delta: number) {
    setDraftItems((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, quantity_g: Math.max(10, item.quantity_g + delta) } : item
      )
    );
  }

  async function saveDraftMeal() {
    if (draftItems.length === 0) return;
    setErrorMsg(null);
    try {
      await vitalClient.logMeal({
        meal_type: mealType,
        input_method: "text",
        cooking_richness: richness,
        items: draftItems.map((d) => ({
          food_id: d.food_id,
          display_name: d.display_name,
          quantity_g: d.quantity_g,
        })),
      });
      setDraftItems([]);
      setStatusMsg("Meal logged & daily fuel targets updated.");
      await loadFuel();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not log meal.");
    }
  }

  // Matches backend nutrition/calculator.py: 0.90/1.00/1.20 on fat_g, +-9 kcal/g
  const richnessFatMult = richness === "home_light" ? 0.9 : richness === "restaurant_rich" ? 1.2 : 1.0;
  const draftTotals = draftItems.reduce(
    (acc, item) => {
      const f = item.quantity_g / 100;
      const baseFat = item.fat_per_100g * f;
      const adjustedFat = baseFat * richnessFatMult;
      const extraOilKcal = (adjustedFat - baseFat) * 9.0;
      acc.kcal += Math.max(0, item.kcal_per_100g * f + extraOilKcal);
      acc.protein += item.protein_per_100g * f;
      acc.fat += Math.max(0, adjustedFat);
      return acc;
    },
    { kcal: 0, protein: 0, fat: 0 }
  );

  const calProgress =
    summary && summary.targets.calories > 0
      ? summary.consumed.calories / summary.targets.calories
      : 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={styles.scroll}
    >
      {/* Prominent AI Food Camera CTA */}
      <VitalSurface elevated style={styles.hero}>
        <ProgressRing
          size={104}
          progress={calProgress}
          color={palette.accentLime}
          label={`${Math.round(summary?.consumed.calories ?? 0)}`}
          sublabel={`/ ${summary?.targets.calories ?? 2000} kcal`}
        />
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={[TYPE.caption, { color: palette.accentLime }]}>FUEL · ADAPTIVE NUTRITION</Text>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {Math.round(summary?.remaining.protein_g ?? 0)} g protein remaining today
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <VitalButton
              label="Scan Your Food"
              compact
              icon={<Camera size={16} color={palette.accentLimeInk} />}
              onPress={() =>
                router.push({ pathname: "/camera-verify", params: { activityType: "eating_lunch" } })
              }
            />
            <Pressable
              onPress={() => setShowCustomizeTargets(true)}
              accessibilityRole="button"
              accessibilityLabel="Customize nutrition targets"
              style={[styles.iconBox, { backgroundColor: palette.surface }]}
            >
              <SlidersHorizontal size={18} color={palette.textPrimary} />
            </Pressable>
          </View>
        </View>
      </VitalSurface>

      {/* Sub-navigation Tabs */}
      <View style={styles.tabRow}>
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "micros", label: "Vitamins & Minerals" },
            { id: "meals", label: "Editor & Search" },
            { id: "history", label: "History" },
          ] as const
        ).map((t) => (
          <Pressable
            key={t.id}
            onPress={() => setTab(t.id)}
            accessibilityRole="button"
            accessibilityLabel={`${t.label} tab`}
            style={[
              styles.tabPill,
              {
                backgroundColor: tab === t.id ? palette.accentLime : palette.surfaceElevated,
              },
            ]}
          >
            <Text
              style={[
                TYPE.caption,
                { color: tab === t.id ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
              ]}
            >
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {errorMsg ? (
        <VitalSurface style={{ borderColor: palette.error, borderWidth: 1 }}>
          <Text style={[TYPE.secondary, { color: palette.error }]}>{errorMsg}</Text>
        </VitalSurface>
      ) : null}
      {statusMsg ? (
        <Text style={[TYPE.secondary, { color: palette.success }]}>{statusMsg}</Text>
      ) : null}

      {tab === "overview" && (
        <>
          <VitalSurface style={{ gap: SPACING.md }}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Macronutrients</Text>
            <NutrientBar
              label="Protein"
              consumed={summary?.consumed.protein_g ?? 0}
              target={summary?.targets.protein_g ?? 120}
              unit="g"
              color={palette.accentLime}
              confidence="Deterministic target · ISSN / goal-adjusted"
            />
            <NutrientBar
              label="Carbohydrates"
              consumed={summary?.consumed.carbs_g ?? 0}
              target={summary?.targets.carbs_g ?? 220}
              unit="g"
              color={palette.accentCyan}
            />
            <NutrientBar
              label="Fat"
              consumed={summary?.consumed.fat_g ?? 0}
              target={summary?.targets.fat_g ?? 65}
              unit="g"
              color={palette.accentAI}
            />
            <NutrientBar
              label="Dietary Fibre"
              consumed={summary?.consumed.fibre_g ?? 0}
              target={summary?.targets.fibre_g ?? 30}
              unit="g"
              color={palette.success}
            />
          </VitalSurface>

          <VitalSurface style={{ gap: SPACING.md }}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Meal Breakdown</Text>
            {(["breakfast", "lunch", "snack", "dinner"] as const).map((slot) => {
              const items = summary?.meal_breakdown?.[slot] ?? [];
              const slotKcal = items.reduce((s, m) => s + m.total_calories, 0);
              return (
                <View key={slot} style={[styles.rowBetween, { paddingVertical: 6 }]}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                    {slot.charAt(0).toUpperCase() + slot.slice(1)} ({items.length})
                  </Text>
                  <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                    {Math.round(slotKcal)} kcal
                  </Text>
                </View>
              );
            })}
          </VitalSurface>

          <VitalSurface style={{ gap: SPACING.sm }}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Suggested Meals for Remaining Targets</Text>
            {recs.map((r) => (
              <View key={r.title} style={[styles.recRow, { borderColor: palette.divider }]}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{r.title}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {r.calories} kcal · {r.protein_g} g protein · ~{r.prep_minutes} min
                </Text>
              </View>
            ))}
          </VitalSurface>
        </>
      )}

      {tab === "micros" && (
        <VitalSurface style={{ gap: SPACING.md }}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Vitamins &amp; Minerals</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {summary?.single_day_disclaimer ??
              "Single-day food logs show estimated intake vs reference guidelines and do not diagnose deficiencies."}
          </Text>
          {(summary?.micronutrients_detail ?? []).map((m) => (
            <NutrientBar
              key={m.key}
              label={`${m.label} (${m.category === "vitamins" ? "Vitamin" : "Mineral"})`}
              consumed={m.consumed}
              target={m.target}
              unit={m.unit}
              color={m.category === "vitamins" ? palette.accentAI : palette.accentCyan}
              confidence={`${m.source} · ${m.confidence.replace(/_/g, " ")}`}
            />
          ))}
        </VitalSurface>
      )}

      {tab === "meals" && (
        <VitalSurface style={{ gap: SPACING.md }}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Food Search &amp; Ingredient Editor</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <VitalInput
                placeholder="Search (e.g. dahi, rice, chicken, paneer)..."
                value={query}
                onChangeText={setQuery}
              />
            </View>
            <VitalButton
              label="Find"
              compact
              icon={<Search size={16} color={palette.accentLimeInk} />}
              onPress={runSearch}
            />
          </View>

          {searchResults.slice(0, 6).map((f) => (
            <View key={f.id} style={[styles.rowBetween, { paddingVertical: 6 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{f.canonical_name}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                  {f.calories_per_100g} kcal · {f.protein_g_per_100g}g P / 100g
                </Text>
              </View>
              <VitalButton label="+ Add" variant="secondary" compact onPress={() => addIngredientToDraft(f)} />
            </View>
          ))}

          {draftItems.length > 0 && (
            <View style={{ gap: 10, marginTop: 8 }}>
              <Text style={[TYPE.h3, { color: palette.accentLimeText }]}>
                Live Meal Editor ({Math.round(draftTotals.kcal)} kcal · {Math.round(draftTotals.protein)} g P · {Math.round(draftTotals.fat * 10) / 10} g F)
              </Text>
              <View style={styles.tabRow}>
                {(["breakfast", "lunch", "snack", "dinner"] as const).map((mt) => (
                  <Pressable
                    key={mt}
                    onPress={() => setMealType(mt)}
                    accessibilityRole="button"
                    accessibilityLabel={`Meal type ${mt}`}
                    style={[
                      styles.tabPill,
                      { backgroundColor: mealType === mt ? palette.accentCyan : palette.surfaceElevated },
                    ]}
                  >
                    <Text style={[TYPE.caption, { color: mealType === mt ? "#0A1017" : palette.textPrimary }]}>
                      {mt}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.tabRow}>
                {(["home_light", "standard", "restaurant_rich"] as const).map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => setRichness(r)}
                    accessibilityRole="button"
                    accessibilityLabel={`Cooking richness ${r.replace("_", " ")}`}
                    style={[
                      styles.tabPill,
                      { backgroundColor: richness === r ? palette.accentAI : palette.surfaceElevated },
                    ]}
                  >
                    <Text style={[TYPE.caption, { color: richness === r ? "#0A1017" : palette.textPrimary }]}>
                      {r.replace("_", " ")}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {draftItems.map((d, idx) => (
                <View key={`${d.food_id}-${idx}`} style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{d.display_name}</Text>
                    <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{d.quantity_g} g</Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Pressable
                      onPress={() => adjustDraftWeight(idx, -25)}
                      accessibilityRole="button"
                      accessibilityLabel={`Decrease ${d.display_name} portion by 25 grams`}
                      style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
                    >
                      <Minus size={14} color={palette.textPrimary} />
                    </Pressable>
                    <Pressable
                      onPress={() => adjustDraftWeight(idx, 25)}
                      accessibilityRole="button"
                      accessibilityLabel={`Increase ${d.display_name} portion by 25 grams`}
                      style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
                    >
                      <Plus size={14} color={palette.textPrimary} />
                    </Pressable>
                    <Pressable
                      onPress={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${d.display_name}`}
                      style={[styles.stepBtn, { backgroundColor: palette.surfaceElevated }]}
                    >
                      <Trash2 size={14} color={palette.error} />
                    </Pressable>
                  </View>
                </View>
              ))}
              <VitalButton label="Confirm & Save Meal" onPress={saveDraftMeal} />
            </View>
          )}
        </VitalSurface>
      )}

      {tab === "history" && (
        <VitalSurface style={{ gap: SPACING.md }}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>7-Day Intake History</Text>
          {history.length === 0 ? (
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              No meals logged in the past 7 days yet.
            </Text>
          ) : (
            history.map((day) => (
              <View key={day.date} style={styles.rowBetween}>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{day.date}</Text>
                <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
                  {day.calories} kcal · {day.protein_g} g protein
                </Text>
              </View>
            ))
          )}
        </VitalSurface>
      )}

      <VitalBottomSheet
        visible={showCustomizeTargets}
        onClose={() => setShowCustomizeTargets(false)}
        title="Customise Daily Fuel Targets"
        subtitle="Deterministic safety floors prevent unsafe deficits"
      >
        <VitalInput label="Daily Calories (kcal)" value={customKcal} onChangeText={setCustomKcal} keyboardType="numeric" />
        <VitalInput label="Protein Target (g)" value={customProtein} onChangeText={setCustomProtein} keyboardType="numeric" />
        <VitalButton
          label="Save Targets"
          onPress={async () => {
            setErrorMsg(null);
            try {
              const res = await vitalClient.customizeTargets({
                calorie_target_kcal: parseInt(customKcal, 10) || 2000,
                protein_g: parseInt(customProtein, 10) || 120,
              });
              setShowCustomizeTargets(false);
              if (res.safety_adjustments.length > 0) {
                setStatusMsg(res.safety_adjustments.join(" "));
              } else {
                setStatusMsg("Custom nutrition targets updated.");
              }
              await loadFuel();
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : "Could not save custom targets.");
            }
          }}
        />
      </VitalBottomSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.lg, paddingBottom: 40 },
  hero: { flexDirection: "row", alignItems: "center", gap: 16 },
  iconBox: { width: 44, height: 44, borderRadius: RADII.md, alignItems: "center", justifyContent: "center" },
  tabRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tabPill: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  recRow: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  stepBtn: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});
