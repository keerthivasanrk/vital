export interface PortionCandidate {
  readonly food_id: string;
  readonly canonical_name: string;
  readonly estimated_quantity_g: number;
  readonly confidence_low_g: number;
  readonly confidence_high_g: number;
  readonly calories: number;
  readonly protein_g: number;
  readonly carbs_g?: number;
  readonly fat_g?: number;
  readonly base_quantity_g?: number;
  readonly base_calories?: number;
  readonly base_protein_g?: number;
  readonly base_carbs_g?: number;
  readonly base_fat_g?: number;
  readonly detected_label: string;
  readonly is_demo?: boolean;
  readonly provider_name?: string;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatNumber(
  value: number,
  options?: { readonly decimals?: number; readonly locale?: string }
): string {
  const safe = finiteOr(value, 0);
  const decimals = options?.decimals ?? 0;
  return new Intl.NumberFormat(options?.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatCalories(kcal: number, locale?: string): string {
  const rounded = Math.round(Math.max(0, finiteOr(kcal, 0)));
  return `${formatNumber(rounded, { decimals: 0, locale })} kcal`;
}

export function formatGrams(grams: number, decimals = 1): string {
  const safe = Math.max(0, finiteOr(grams, 0));
  const rounded = Number(safe.toFixed(decimals));
  const shown = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(decimals);
  return `${shown} g`;
}

export function formatXP(xp: number, locale?: string): string {
  const safe = Math.round(Math.max(0, finiteOr(xp, 0)));
  return `${formatNumber(safe, { decimals: 0, locale })} VITAL XP`;
}

export function formatXPDelta(xp: number, locale?: string): string {
  const safe = Math.round(Math.max(0, finiteOr(xp, 0)));
  return `+${formatNumber(safe, { decimals: 0, locale })} XP`;
}

export function formatHydrationTotal(ml: number): string {
  const safeMl = Math.max(0, finiteOr(ml, 0));
  return `${(safeMl / 1000).toFixed(2)} L`;
}

export function formatHydrationMl(ml: number, locale?: string): string {
  const safeMl = Math.round(Math.max(0, finiteOr(ml, 0)));
  return `${formatNumber(safeMl, { decimals: 0, locale })} ml`;
}

export function formatHydrationChip(ml: number, locale?: string): string {
  const safeMl = Math.round(Math.max(0, finiteOr(ml, 0)));
  return `+${formatNumber(safeMl, { decimals: 0, locale })} ml`;
}

export function formatPortionRange(lowG: number, estG: number, highG: number): string {
  const safeEst = Math.max(0, finiteOr(estG, 0));
  const safeLow = Math.min(safeEst, Math.max(0, finiteOr(lowG, safeEst)));
  const safeHigh = Math.max(safeEst, finiteOr(highG, safeEst));
  return `~${Math.round(safeLow)}–${Math.round(safeHigh)} g`;
}

export interface Gst18Breakdown {
  readonly subtotalPaise: number;
  readonly gstPaise: number;
  readonly totalPaise: number;
  readonly taxInclusive: boolean;
}

export function formatInrFromPaise(
  paise: number,
  options?: { readonly showDecimals?: boolean }
): string {
  const safePaise = Math.round(finiteOr(paise, 0));
  const rupees = Math.abs(safePaise) / 100;
  const hasFraction = safePaise % 100 !== 0;
  const decimals = options?.showDecimals ? 2 : hasFraction ? 2 : 0;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(rupees);
  return safePaise < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function computeGst18Breakdown(
  amountPaise: number,
  taxInclusive = true
): Gst18Breakdown {
  const gstRateBps = 1800;
  const safePaise = Math.max(0, Math.round(finiteOr(amountPaise, 0)));
  if (taxInclusive) {
    const subtotalPaise = Math.round((safePaise * 10_000) / (10_000 + gstRateBps));
    return {
      subtotalPaise,
      gstPaise: safePaise - subtotalPaise,
      totalPaise: safePaise,
      taxInclusive: true,
    };
  }
  const gstPaise = Math.floor((safePaise * gstRateBps) / 10_000);
  return {
    subtotalPaise: safePaise,
    gstPaise,
    totalPaise: safePaise + gstPaise,
    taxInclusive: false,
  };
}

export function scalePortionCandidate(
  candidate: PortionCandidate,
  deltaG: number
): PortionCandidate {
  const minGrams = 20;
  const currentQty = Math.max(0, finiteOr(candidate.estimated_quantity_g, minGrams));
  const nextQty = Math.max(minGrams, round1(currentQty + finiteOr(deltaG, 0)));

  const lowRatio =
    currentQty > 0
      ? clamp(finiteOr(candidate.confidence_low_g, currentQty * 0.8) / currentQty, 0, 1)
      : 0.8;
  const highRatio =
    currentQty > 0
      ? Math.max(1, finiteOr(candidate.confidence_high_g, currentQty * 1.2) / currentQty)
      : 1.2;

  const scaledLow = Math.min(nextQty, Math.max(0, round1(nextQty * lowRatio)));
  const scaledHigh = Math.max(nextQty, round1(nextQty * highRatio));

  const baseQty =
    candidate.base_quantity_g && candidate.base_quantity_g > 0
      ? candidate.base_quantity_g
      : currentQty > 0
        ? currentQty
        : nextQty;
  const baseCalories = Math.max(0, finiteOr(candidate.base_calories ?? candidate.calories, 0));
  const baseProtein = Math.max(0, finiteOr(candidate.base_protein_g ?? candidate.protein_g, 0));
  const baseCarbs =
    candidate.base_carbs_g !== undefined
      ? Math.max(0, finiteOr(candidate.base_carbs_g, 0))
      : candidate.carbs_g !== undefined
        ? Math.max(0, finiteOr(candidate.carbs_g, 0))
        : undefined;
  const baseFat =
    candidate.base_fat_g !== undefined
      ? Math.max(0, finiteOr(candidate.base_fat_g, 0))
      : candidate.fat_g !== undefined
        ? Math.max(0, finiteOr(candidate.fat_g, 0))
        : undefined;

  const ratioFromBase = baseQty > 0 ? nextQty / baseQty : 1;

  return {
    ...candidate,
    base_quantity_g: baseQty,
    base_calories: baseCalories,
    base_protein_g: baseProtein,
    ...(baseCarbs !== undefined ? { base_carbs_g: baseCarbs } : {}),
    ...(baseFat !== undefined ? { base_fat_g: baseFat } : {}),
    estimated_quantity_g: nextQty,
    confidence_low_g: scaledLow,
    confidence_high_g: scaledHigh,
    calories: round1(baseCalories * ratioFromBase),
    protein_g: round1(baseProtein * ratioFromBase),
    ...(baseCarbs !== undefined ? { carbs_g: round1(baseCarbs * ratioFromBase) } : {}),
    ...(baseFat !== undefined ? { fat_g: round1(baseFat * ratioFromBase) } : {}),
  };
}
