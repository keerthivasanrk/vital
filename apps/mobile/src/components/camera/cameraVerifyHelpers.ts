import type { PendingFuelDraft } from "@/src/components/fuel/fuelDraftBridge";
import type { FoodRecognitionCandidate } from "@/src/lib/api";
import type { CookingRichness } from "@/src/lib/copy";
import type { PortionCandidate } from "@/src/lib/format";

export function resolveMealTypeFromActivity(
  activityType: string
): "breakfast" | "lunch" | "snack" | "dinner" {
  if (activityType.includes("breakfast")) return "breakfast";
  if (activityType.includes("dinner")) return "dinner";
  if (activityType.includes("snack")) return "snack";
  return "lunch";
}

export function mapRecognitionCandidates(
  raw: readonly FoodRecognitionCandidate[]
): PortionCandidate[] {
  return raw.map((c) => ({
    ...c,
    base_quantity_g: c.estimated_quantity_g,
    base_calories: c.calories,
    base_protein_g: c.protein_g,
    base_carbs_g: c.carbs_g,
    base_fat_g: c.fat_g,
  }));
}

export function buildMealLogPayloadFromCamera(params: {
  readonly resolvedType: string;
  readonly cookingRichness: CookingRichness;
  readonly evidenceId: string | null;
  readonly photoRetained: boolean;
  readonly candidates: readonly PortionCandidate[];
}) {
  return {
    meal_type: resolveMealTypeFromActivity(params.resolvedType),
    input_method: "camera" as const,
    evidence_id: params.photoRetained ? (params.evidenceId ?? undefined) : undefined,
    cooking_richness: params.cookingRichness,
    items: params.candidates.map((c) => ({
      food_id: c.food_id,
      display_name: c.canonical_name,
      quantity_g: c.estimated_quantity_g,
      confidence_low_g: c.confidence_low_g,
      confidence_high_g: c.confidence_high_g,
      detected_label: c.detected_label,
    })),
  };
}

export function buildPendingDraftFromCandidates(params: {
  readonly resolvedType: string;
  readonly cookingRichness: CookingRichness;
  readonly evidenceId: string | null;
  readonly candidates: readonly PortionCandidate[];
}): PendingFuelDraft {
  return {
    meal_type: resolveMealTypeFromActivity(params.resolvedType),
    cooking_richness: params.cookingRichness,
    evidence_id: params.evidenceId,
    input_method: "camera",
    items: params.candidates.map((c) => {
      const qty = Math.max(1, c.estimated_quantity_g);
      const factor = 100 / qty;
      return {
        food_id: c.food_id || null,
        display_name: c.canonical_name,
        quantity_g: c.estimated_quantity_g,
        calories_per_100g: Math.round(c.calories * factor * 10) / 10,
        protein_g_per_100g: Math.round(c.protein_g * factor * 10) / 10,
        carbs_g_per_100g: Math.round((c.carbs_g ?? 0) * factor * 10) / 10,
        fat_g_per_100g: Math.round((c.fat_g ?? 0) * factor * 10) / 10,
        fibre_g_per_100g: 1,
      };
    }),
  };
}
