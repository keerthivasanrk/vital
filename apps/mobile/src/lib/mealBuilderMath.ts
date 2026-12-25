import type {
  OfflineDensityTables,
  OfflineFoodEntry,
} from "@/src/lib/api/fitnessNutritionPhase3Types";
import type { CookingRichness } from "@/src/lib/copy";
import {
  MASS_G,
  filterOfflineFoods,
  normToken,
  resolveOfflineUnitToGrams,
  round2,
  type OfflineFoodSearchOptions,
  type ResolveUnitInput,
  type ResolvedUnitResult,
} from "@/src/lib/mealBuilderSearch";

export {
  filterOfflineFoods,
  resolveOfflineUnitToGrams,
  type OfflineFoodSearchOptions,
  type ResolveUnitInput,
  type ResolvedUnitResult,
};

export interface DraftMealItemInput {
  readonly food?: OfflineFoodEntry | null;
  readonly display_name?: string;
  readonly quantity_g?: number | null;
  readonly unit?: string | null;
  readonly serving_count?: number | null;
  readonly added_oil_g?: number;
  readonly is_raw_weight?: boolean;
  readonly raw_to_cooked_ratio?: number;
  readonly calories_per_100g?: number;
  readonly protein_g_per_100g?: number;
  readonly carbs_g_per_100g?: number;
  readonly fat_g_per_100g?: number;
  readonly fibre_g_per_100g?: number;
  readonly nutrient_basis?: string;
}

export interface MealNutritionContext {
  readonly cooking_richness?: CookingRichness | string;
  readonly shared_servings?: number;
  readonly consumed_fraction?: number;
  readonly custom_utensils?: Readonly<Record<string, number>> | null;
  readonly densities?: OfflineDensityTables | null;
}

export interface ComputedMealItemNutrition {
  readonly display_name: string;
  readonly food_id: string | null;
  readonly pot_grams: number;
  readonly quantity_g: number;
  readonly added_oil_g: number;
  readonly unit_basis: string;
  readonly calories: number;
  readonly protein_g: number;
  readonly carbs_g: number;
  readonly fat_g: number;
  readonly fibre_g: number;
}

export interface DraftMealTotalsResult {
  readonly items: readonly ComputedMealItemNutrition[];
  readonly scale_factor: number;
  readonly total_grams: number;
  readonly total_added_oil_g: number;
  readonly total_calories: number;
  readonly total_protein_g: number;
  readonly total_carbs_g: number;
  readonly total_fat_g: number;
  readonly total_fibre_g: number;
}

const RICHNESS_MULT: Readonly<Record<string, number>> = {
  home_light: 0.9,
  standard: 1.0,
  restaurant_rich: 1.2,
};

export function computeMealItemNutrition(
  item: DraftMealItemInput,
  ctx?: MealNutritionContext
): ComputedMealItemNutrition {
  const shared = Math.max(1, ctx?.shared_servings ?? 1);
  const consumed = Math.min(1, Math.max(0.01, ctx?.consumed_fraction ?? 1));
  const scaleFactor = consumed / shared;
  const food = item.food ?? null;

  let potGrams: number;
  let unitBasis = "explicit_grams";
  if (item.unit && item.unit.trim()) {
    const uKey = normToken(item.unit);
    if (MASS_G[uKey] === 1 && item.quantity_g != null && item.serving_count == null) {
      potGrams = round2(item.quantity_g);
      unitBasis = `mass:${uKey}`;
    } else {
      const resolved = resolveOfflineUnitToGrams({
        quantity: item.serving_count ?? 1,
        unit: item.unit,
        food,
        densities: ctx?.densities,
        customUtensils: ctx?.custom_utensils,
      });
      potGrams = resolved.grams;
      unitBasis = resolved.basis;
    }
  } else {
    potGrams = round2(item.quantity_g ?? food?.default_serving_g ?? 100);
  }

  const portionG = round2(Math.max(0.01, potGrams * scaleFactor));
  const oilG = round2(Math.max(0, (item.added_oil_g ?? 0) * scaleFactor));
  const basis = (item.nutrient_basis ?? food?.nutrient_basis ?? "cooked").trim().toLowerCase();
  const ratio = item.raw_to_cooked_ratio && item.raw_to_cooked_ratio > 0 ? item.raw_to_cooked_ratio : 1;
  const effG = !item.is_raw_weight && basis === "raw"
    ? portionG / ratio
    : item.is_raw_weight && basis === "cooked"
      ? portionG * ratio
      : portionG;

  const factor = effG / 100;
  const richMult = RICHNESS_MULT[ctx?.cooking_richness ?? "standard"] ?? 1;
  const kcal100 = item.calories_per_100g ?? food?.calories_per_100g ?? 150;
  const prot100 = item.protein_g_per_100g ?? food?.protein_g_per_100g ?? 5;
  const carbs100 = item.carbs_g_per_100g ?? food?.carbs_g_per_100g ?? 20;
  const fat100 = item.fat_g_per_100g ?? food?.fat_g_per_100g ?? 5;
  const fib100 = item.fibre_g_per_100g ?? food?.fibre_g_per_100g ?? 1;

  const baseFat = fat100 * factor;
  const fat = round2(baseFat * richMult);
  const extraOilKcal = (fat - baseFat) * 9;
  const oilFactor = oilG / 100;

  return {
    display_name: item.display_name ?? food?.canonical_name ?? "Custom Item",
    food_id: food?.id ?? null,
    pot_grams: potGrams,
    quantity_g: portionG,
    added_oil_g: oilG,
    unit_basis: unitBasis,
    calories: Math.max(0, round2(kcal100 * factor + extraOilKcal + 884 * oilFactor)),
    protein_g: round2(prot100 * factor),
    carbs_g: round2(carbs100 * factor),
    fat_g: Math.max(0, round2(fat + 100 * oilFactor)),
    fibre_g: round2(fib100 * factor),
  };
}

export function computeDraftMealTotals(
  items: readonly DraftMealItemInput[],
  ctx?: MealNutritionContext
): DraftMealTotalsResult {
  const shared = Math.max(1, ctx?.shared_servings ?? 1);
  const consumed = Math.min(1, Math.max(0.01, ctx?.consumed_fraction ?? 1));
  const computed = items.map((it) => computeMealItemNutrition(it, ctx));
  return {
    items: computed,
    scale_factor: round2(consumed / shared),
    total_grams: round2(computed.reduce((s, it) => s + it.quantity_g, 0)),
    total_added_oil_g: round2(computed.reduce((s, it) => s + it.added_oil_g, 0)),
    total_calories: round2(computed.reduce((s, it) => s + it.calories, 0)),
    total_protein_g: round2(computed.reduce((s, it) => s + it.protein_g, 0)),
    total_carbs_g: round2(computed.reduce((s, it) => s + it.carbs_g, 0)),
    total_fat_g: round2(computed.reduce((s, it) => s + it.fat_g, 0)),
    total_fibre_g: round2(computed.reduce((s, it) => s + it.fibre_g, 0)),
  };
}
