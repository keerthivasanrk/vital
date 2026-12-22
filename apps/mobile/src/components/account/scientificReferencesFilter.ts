import { Linking } from "react-native";
import type { ScientificReferenceItem } from "@/src/lib/api";

export type ReferenceCategory = "all" | "nutrition" | "training" | "hydration" | "screening";

const CATEGORY_BY_ID: Readonly<Record<string, Exclude<ReferenceCategory, "all">>> = {
  "icmr-nin-dgi-2024": "nutrition",
  "icmr-nin-rda-2024": "nutrition",
  "issn-protein-2017": "nutrition",
  "issn-diets-2017": "nutrition",
  "mifflin-st-jeor-1990": "nutrition",
  "katch-mcardle-1996": "nutrition",
  "who-pa-2020": "training",
  "acsm-rt-2026": "training",
  "aasm-sleep-2015": "training",
  "habit-formation-2024": "training",
  "bct-mhealth-2023": "training",
  "social-health-comp": "training",
  "efsa-water-2010": "hydration",
  "who-bmi-asia-pacific-2000": "screening",
  "nice-whtr-2022": "screening",
  "parq-plus-2024": "screening",
};

export function classifyReferenceCategory(
  item: ScientificReferenceItem
): Exclude<ReferenceCategory, "all"> {
  const mapped = CATEGORY_BY_ID[item.id];
  if (mapped) return mapped;

  const text = `${item.id} ${item.title} ${item.mapped_rule}`.toLowerCase();
  if (text.includes("water") || text.includes("hydration") || text.includes("fluid")) {
    return "hydration";
  }
  if (
    text.includes("par-q") ||
    text.includes("bmi") ||
    text.includes("waist") ||
    text.includes("screening")
  ) {
    return "screening";
  }
  if (
    text.includes("diet") ||
    text.includes("protein") ||
    text.includes("nutrient") ||
    text.includes("bmr") ||
    text.includes("kcal") ||
    text.includes("fibre")
  ) {
    return "nutrition";
  }
  return "training";
}

export function filterScientificReferences(
  items: readonly ScientificReferenceItem[],
  query: string,
  category: ReferenceCategory
): readonly ScientificReferenceItem[] {
  const needle = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== "all" && classifyReferenceCategory(item) !== category) {
      return false;
    }
    if (!needle) return true;
    const haystack = [
      item.title,
      item.source,
      item.org,
      item.mapped_rule,
      item.intended_population,
      item.evidence_limitation,
      item.id,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export async function openReferencePrimarySource(url: string): Promise<boolean> {
  const trimmed = url.trim();
  if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
    return false;
  }
  const canOpen = await Linking.canOpenURL(trimmed);
  if (!canOpen) return false;
  await Linking.openURL(trimmed);
  return true;
}
