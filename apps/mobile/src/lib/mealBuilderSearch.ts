import type {
  OfflineCatalogPayload,
  OfflineDensityTables,
  OfflineFoodEntry,
} from "@/src/lib/api/fitnessNutritionPhase3Types";

export interface OfflineFoodSearchOptions {
  readonly dietary_tag?: string;
  readonly jain_only?: boolean;
  readonly fasting_ok?: boolean;
  readonly limit?: number;
}

export interface ResolveUnitInput {
  readonly quantity: number;
  readonly unit: string;
  readonly food?: Pick<
    OfflineFoodEntry,
    "canonical_name" | "category" | "default_serving_g" | "density_g_per_ml" | "serving_options"
  > | null;
  readonly densities?: OfflineDensityTables | null;
  readonly customUtensils?: Readonly<Record<string, number>> | null;
}

export interface ResolvedUnitResult {
  readonly grams: number;
  readonly basis: string;
}

const DEFAULT_UTENSILS_ML: Readonly<Record<string, number>> = {
  small_katori: 120, medium_bowl: 220, large_bowl: 350, cup: 240,
  glass: 250, tbsp: 15, tsp: 5, standard_plate_portion: 250,
};
const UTENSIL_ALIASES: Readonly<Record<string, string>> = {
  katori: "small_katori", katoris: "small_katori", small_katoris: "small_katori",
  bowl: "medium_bowl", bowls: "medium_bowl", medium_bowls: "medium_bowl",
  large_bowls: "large_bowl", cups: "cup", glasses: "glass",
  tbsps: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp",
  tsps: "tsp", teaspoon: "tsp", teaspoons: "tsp",
  plate: "standard_plate_portion", plates: "standard_plate_portion",
};
const DEFAULT_PIECES_G: Readonly<Record<string, number>> = {
  roti: 40, idli: 40, egg: 50, dosa: 85, slice: 30, banana: 118, scoop: 30,
};
const PIECE_ALIASES: Readonly<Record<string, string>> = {
  rotis: "roti", chapati: "roti", chapatis: "roti", phulka: "roti", phulkas: "roti",
  idlis: "idli", eggs: "egg", anda: "egg", andas: "egg", dosas: "dosa",
  slices: "slice", bananas: "banana", scoops: "scoop",
};
export const MASS_G: Readonly<Record<string, number>> = {
  g: 1, gm: 1, gms: 1, gram: 1, grams: 1, kg: 1000, kilogram: 1000, kilograms: 1000,
};
const VOLUME_ML: Readonly<Record<string, number>> = {
  ml: 1, milliliter: 1, milliliters: 1, millilitre: 1, millilitres: 1,
  l: 1000, liter: 1000, liters: 1000, litre: 1000, litres: 1000,
};
const GENERIC_UNITS = new Set([
  "piece", "pieces", "pc", "pcs", "unit", "units", "serving", "servings", "portion", "portions", "each", "whole",
]);
const CATEGORY_DENSITIES: Readonly<Record<string, number>> = {
  grains: 0.7, legumes: 0.82, dairy: 1.03, fats: 0.92, vegetables: 0.72,
  fruits: 0.85, poultry: 0.98, meat: 0.98, seafood: 0.98, eggs: 1.01,
  beverages: 1.01, snacks: 0.55, nuts_seeds: 0.62, condiments: 1.1, fasting: 0.78, composite: 0.88,
};

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function normToken(raw: string): string {
  return raw.trim().toLowerCase().replace(/-/g, " ").split(/\s+/).filter(Boolean).join("_");
}

function cleanText(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9./_\s]/g, " ").split(/\s+/).filter(Boolean).join(" ");
}

function phoneticKey(raw: string): string {
  let s = cleanText(raw).replace(/\s+/g, "");
  const reps: readonly (readonly [string, string])[] = [
    ["aa", "a"], ["ee", "i"], ["oo", "u"], ["ph", "f"], ["bh", "b"],
    ["dh", "d"], ["kh", "k"], ["th", "t"], ["sh", "s"],
  ];
  for (const [src, dst] of reps) s = s.split(src).join(dst);
  return s.replace(/([a-z])\1+/g, "$1");
}

function diceScore(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i += 1) {
    const bg = a.slice(i, i + 2);
    counts.set(bg, (counts.get(bg) ?? 0) + 1);
  }
  let hits = 0;
  for (let i = 0; i < b.length - 1; i += 1) {
    const bg = b.slice(i, i + 2);
    const left = counts.get(bg) ?? 0;
    if (left > 0) {
      hits += 1;
      counts.set(bg, left - 1);
    }
  }
  return (2 * hits) / (a.length - 1 + (b.length - 1));
}

function scoreCandidate(qClean: string, qPhon: string, qTokens: readonly string[], cand: string): number {
  const cClean = cleanText(cand);
  if (!qClean || !cClean) return 0;
  if (qClean === cClean) return 1;
  const cTokens = new Set(cClean.split(" "));
  if (qTokens.every((t) => cTokens.has(t))) {
    return Math.min(0.95, 0.84 + 0.11 * (qTokens.length / Math.max(1, cTokens.size)));
  }
  if (qClean.length >= 3 && cClean.includes(qClean)) {
    return cClean.startsWith(qClean) ? 0.9 : 0.84;
  }
  const seq = diceScore(qClean, cClean);
  const phon = diceScore(qPhon, phoneticKey(cClean)) * 0.96;
  const overlap = qTokens.filter((t) => cTokens.has(t)).length / new Set([...qTokens, ...cTokens]).size;
  return Math.max(seq, phon, overlap * 0.9);
}

function matchesFilter(food: OfflineFoodEntry, opts?: OfflineFoodSearchOptions): boolean {
  const tags = new Set(food.dietary_tags.map((t) => t.trim().toLowerCase()));
  if (opts?.jain_only && !tags.has("jain_safe") && !tags.has("jain")) return false;
  if (opts?.fasting_ok && !tags.has("fasting_navratri") && !tags.has("fasting") && food.category !== "fasting") {
    return false;
  }
  const df = opts?.dietary_tag?.trim().toLowerCase();
  if (!df) return true;
  if (df === "jain" || df === "jain_safe") return tags.has("jain_safe") || tags.has("jain");
  if (df === "eggitarian") return tags.has("eggitarian") || tags.has("vegetarian") || tags.has("vegetarian_eggitarian");
  if (df === "fasting" || df === "fasting_navratri") {
    return tags.has("fasting_navratri") || tags.has("fasting") || food.category === "fasting";
  }
  if (df === "non_veg" || df === "non_vegetarian") return tags.has("non_veg") || tags.has("non_vegetarian");
  return tags.has(df);
}

export function filterOfflineFoods(
  catalogOrFoods: OfflineCatalogPayload | readonly OfflineFoodEntry[],
  query: string,
  options?: OfflineFoodSearchOptions
): readonly OfflineFoodEntry[] {
  const foods = Array.isArray(catalogOrFoods) ? catalogOrFoods : (catalogOrFoods as OfflineCatalogPayload).foods;
  const extraAliases = new Map<string, string[]>();
  if (!Array.isArray(catalogOrFoods)) {
    for (const row of (catalogOrFoods as OfflineCatalogPayload).aliases) {
      const list = extraAliases.get(row.food_id) ?? [];
      list.push(row.alias_name);
      extraAliases.set(row.food_id, list);
    }
  }
  const limit = Math.max(1, Math.min(200, options?.limit ?? 20));
  const filtered = foods.filter((f) => matchesFilter(f, options));
  const qClean = cleanText(query);
  if (!qClean) {
    return [...filtered]
      .sort((a, b) =>
        Number(b.is_indian_dish) - Number(a.is_indian_dish) ||
        Number(b.verified) - Number(a.verified) ||
        a.canonical_name.localeCompare(b.canonical_name)
      )
      .slice(0, limit);
  }
  const qPhon = phoneticKey(qClean);
  const qTokens = qClean.split(" ");
  const minThresh = qClean.length <= 5 ? 0.56 : 0.6;
  const ranked: { readonly food: OfflineFoodEntry; readonly score: number }[] = [];
  for (const food of filtered) {
    const terms = [food.canonical_name, ...food.aliases, ...(extraAliases.get(food.id) ?? [])];
    let best = 0;
    for (const term of terms) {
      best = Math.max(best, scoreCandidate(qClean, qPhon, qTokens, term));
    }
    if (best >= minThresh) ranked.push({ food, score: best });
  }
  ranked.sort((a, b) =>
    b.score - a.score ||
    Number(b.food.is_indian_dish) - Number(a.food.is_indian_dish) ||
    a.food.canonical_name.localeCompare(b.food.canonical_name)
  );
  return ranked.slice(0, limit).map((r) => r.food);
}

function resolveDensity(food?: ResolveUnitInput["food"], densities?: OfflineDensityTables | null): number {
  if (food?.density_g_per_ml && food.density_g_per_ml > 0) return food.density_g_per_ml;
  const name = food?.canonical_name?.trim().toLowerCase() ?? "";
  if (name && densities?.overrides) {
    if (densities.overrides[name] !== undefined) return densities.overrides[name];
    const hit = Object.keys(densities.overrides).sort((a, b) => b.length - a.length).find((k) => name.includes(k));
    if (hit) return densities.overrides[hit];
  }
  const cat = food?.category?.trim().toLowerCase() ?? "composite";
  return densities?.by_category?.[cat] ?? CATEGORY_DENSITIES[cat] ?? densities?.default_g_per_ml ?? 0.95;
}

export function resolveOfflineUnitToGrams(input: ResolveUnitInput): ResolvedUnitResult {
  const { quantity, unit, food, densities, customUtensils } = input;
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantity must be positive.");
  const unitKey = normToken(unit);
  if (!unitKey) throw new Error("Unit cannot be empty.");
  if (MASS_G[unitKey] !== undefined) return { grams: round2(quantity * MASS_G[unitKey]), basis: `mass:${unitKey}` };
  const density = resolveDensity(food, densities);
  if (VOLUME_ML[unitKey] !== undefined) {
    return { grams: round2(quantity * VOLUME_ML[unitKey] * density), basis: `volume:${unitKey}` };
  }
  const aliasUtensil = UTENSIL_ALIASES[unitKey] ?? unitKey;
  if (customUtensils) {
    for (const [k, v] of Object.entries(customUtensils)) {
      const nk = normToken(k);
      if (v > 0 && (nk === unitKey || nk === aliasUtensil)) {
        return { grams: round2(quantity * v * density), basis: `custom_utensil:${nk}` };
      }
    }
  }
  const utensils = { ...DEFAULT_UTENSILS_ML, ...(densities?.utensils_ml ?? {}) };
  if (utensils[aliasUtensil] !== undefined) {
    return { grams: round2(quantity * utensils[aliasUtensil] * density), basis: `utensil:${aliasUtensil}` };
  }
  const aliasPiece = PIECE_ALIASES[unitKey] ?? unitKey;
  const pieceOverride = food?.serving_options?.[aliasPiece] ?? food?.serving_options?.[unitKey];
  const pieceTable = { ...DEFAULT_PIECES_G, ...(densities?.pieces_g ?? {}) };
  if (pieceTable[aliasPiece] !== undefined) {
    const wt = pieceOverride && pieceOverride > 0 ? pieceOverride : pieceTable[aliasPiece];
    return { grams: round2(quantity * wt), basis: pieceOverride ? "piece_override" : `piece:${aliasPiece}` };
  }
  if (GENERIC_UNITS.has(unitKey)) {
    const wt = pieceOverride ?? food?.serving_options?.serving ?? food?.default_serving_g;
    if (wt && wt > 0) return { grams: round2(quantity * wt), basis: "piece:serving" };
    throw new Error(`Serving weight missing for unit '${unit}'.`);
  }
  if (pieceOverride && pieceOverride > 0) return { grams: round2(quantity * pieceOverride), basis: `serving_option:${unitKey}` };
  throw new Error(`Unsupported nutrition unit '${unit}'.`);
}
