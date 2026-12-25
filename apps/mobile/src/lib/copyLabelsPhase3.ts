export type FoodUnit =
  | "small_katori"
  | "medium_bowl"
  | "large_bowl"
  | "cup"
  | "tbsp"
  | "tsp"
  | "glass"
  | "roti"
  | "piece"
  | "grams";

export type FastingMode =
  | "Navratri"
  | "Ramadan"
  | "Ekadashi"
  | "Intermittent"
  | "custom";

export type SupplementEntryKind = "supplement" | "fasting" | "alcohol";

export type NutrientStatus =
  | "not_available"
  | "low"
  | "on_track"
  | "high"
  | "above_ul";

export type FoodModerationStatus = "pending" | "approved" | "rejected";
export type FoodReportStatus = "open" | "resolved_updated" | "dismissed";
export type TargetModeLabel = "recommended" | "custom";
export type MealInputMethod = "camera" | "voice" | "text" | "barcode" | "recipe";

export const FOOD_UNIT_LABELS: Readonly<Record<FoodUnit, string>> = {
  small_katori: "Small Katori",
  medium_bowl: "Medium Bowl",
  large_bowl: "Large Bowl",
  cup: "Cup",
  tbsp: "Tablespoon (tbsp)",
  tsp: "Teaspoon (tsp)",
  glass: "Glass",
  roti: "Roti",
  piece: "Piece",
  grams: "Grams (g)",
};

export const FASTING_MODE_LABELS: Readonly<Record<FastingMode, string>> = {
  Navratri: "Navratri Fast",
  Ramadan: "Ramadan Fast",
  Ekadashi: "Ekadashi Fast",
  Intermittent: "Intermittent Fasting",
  custom: "Custom Fasting",
};

export const SUPPLEMENT_ENTRY_KIND_LABELS: Readonly<Record<SupplementEntryKind, string>> = {
  supplement: "Supplement",
  fasting: "Fasting",
  alcohol: "Alcohol",
};

export const NUTRIENT_STATUS_LABELS: Readonly<Record<NutrientStatus, string>> = {
  not_available: "Not available",
  low: "Below Target",
  on_track: "On Track",
  high: "Above Reference",
  above_ul: "Above Upper Limit",
};

export const FOOD_MODERATION_STATUS_LABELS: Readonly<Record<FoodModerationStatus, string>> = {
  pending: "Pending Review",
  approved: "Approved",
  rejected: "Rejected",
};

export const FOOD_REPORT_STATUS_LABELS: Readonly<Record<FoodReportStatus, string>> = {
  open: "Open",
  resolved_updated: "Resolved & Updated",
  dismissed: "Dismissed",
};

export const TARGET_MODE_LABELS: Readonly<Record<TargetModeLabel, string>> = {
  recommended: "Recommended",
  custom: "Custom",
};

export const MEAL_INPUT_METHOD_LABELS: Readonly<Record<MealInputMethod, string>> = {
  camera: "Photo Assist",
  voice: "Voice",
  text: "Text Search",
  barcode: "Barcode",
  recipe: "Recipe",
};
