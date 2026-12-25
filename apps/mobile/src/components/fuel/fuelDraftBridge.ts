import type { CookingRichness, MealType } from "@/src/lib/copy";

export interface PendingFuelDraftItem {
  readonly food_id: string | null;
  readonly display_name: string;
  readonly quantity_g: number;
  readonly calories_per_100g: number;
  readonly protein_g_per_100g: number;
  readonly carbs_g_per_100g: number;
  readonly fat_g_per_100g: number;
  readonly fibre_g_per_100g: number;
}

export interface PendingFuelDraft {
  readonly meal_type: Exclude<MealType, "other">;
  readonly cooking_richness: CookingRichness;
  readonly evidence_id?: string | null;
  readonly input_method: "camera" | "voice" | "text" | "barcode" | "recipe";
  readonly items: readonly PendingFuelDraftItem[];
}

let pendingDraft: PendingFuelDraft | null = null;

export function setPendingFuelDraft(draft: PendingFuelDraft | null): void {
  pendingDraft = draft;
}

export function consumePendingFuelDraft(): PendingFuelDraft | null {
  const current = pendingDraft;
  pendingDraft = null;
  return current;
}
