import { useCallback, useMemo, useState } from "react";
import { isNoNumbersActive } from "@/src/components/fuel/fuelTypes";
import {
  type AuraPlanResponse,
  type MicronutrientDetail,
  type NutritionSummary,
  vitalClient,
} from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";

export type NutrientCategoryFilter = "all" | "macros" | "lipids" | "minerals" | "vitamins";

export const NUTRIENT_CATEGORY_TABS: readonly {
  readonly id: NutrientCategoryFilter;
  readonly label: string;
}[] = [
  { id: "all", label: "All" },
  { id: "macros", label: "Energy & Macros" },
  { id: "lipids", label: "Fat Quality & Fibre" },
  { id: "minerals", label: "Minerals" },
  { id: "vitamins", label: "Vitamins" },
];

export function useNutrientsState() {
  const [summary, setSummary] = useState<NutritionSummary | null>(null);
  const [auraPlan, setAuraPlan] = useState<AuraPlanResponse | null>(null);
  const [category, setCategory] = useState<NutrientCategoryFilter>("all");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNutrients = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sumRes, planSettled] = await Promise.all([
        vitalClient.getNutritionSummary(),
        vitalClient.getAuraPlan().then(
          (val) => ({ ok: true as const, val }),
          () => ({ ok: false as const })
        ),
      ]);
      setSummary(sumRes);
      if (planSettled.ok) {
        setAuraPlan(planSettled.val);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load 24-nutrient breakdown."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const noNumbersMode = isNoNumbersActive(summary, auraPlan);
  const allNutrients = useMemo<readonly MicronutrientDetail[]>(
    () => summary?.micronutrients_detail ?? [],
    [summary]
  );

  const filteredNutrients = useMemo(() => {
    if (category === "all") return allNutrients;
    return allNutrients.filter((item) => item.category === category);
  }, [allNutrients, category]);

  const unmeasuredCount = useMemo(() => {
    if (summary?.unmeasured_nutrients_count !== undefined) {
      return summary.unmeasured_nutrients_count;
    }
    return allNutrients.filter(
      (n) => n.available === false || n.status === "not_available"
    ).length;
  }, [allNutrients, summary]);

  const coveragePct = useMemo(() => {
    if (summary?.measured_coverage_pct !== undefined && summary.measured_coverage_pct !== null) {
      return summary.measured_coverage_pct;
    }
    if (allNutrients.length === 0) return 0;
    const measured = allNutrients.length - unmeasuredCount;
    return Math.round((measured / allNutrients.length) * 1000) / 10;
  }, [allNutrients.length, summary, unmeasuredCount]);

  const tulWarnings = useMemo(() => {
    const top = summary?.tul_warnings ?? [];
    if (top.length > 0) return top;
    return allNutrients
      .filter((n) => Boolean(n.tul_warning))
      .map((n) => `${n.label}: ${n.tul_warning}`);
  }, [allNutrients, summary]);

  const hasTulWarnings = Boolean(summary?.has_tul_warnings) || tulWarnings.length > 0;
  const disclaimer = summary?.single_day_disclaimer ?? i18n.t("fuel.singleDayDisclaimer");

  return {
    summary,
    category,
    setCategory,
    loading,
    errorMsg,
    noNumbersMode,
    allNutrients,
    filteredNutrients,
    coveragePct,
    unmeasuredCount,
    tulWarnings,
    hasTulWarnings,
    disclaimer,
    loadNutrients,
  };
}
