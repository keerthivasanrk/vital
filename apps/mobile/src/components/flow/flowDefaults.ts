import type {
  HydrationBeverageOption,
  HydrationBeverageType,
  HydrationPresetItem,
} from "@/src/lib/api";

export const CORE_BEVERAGE_ORDER: readonly HydrationBeverageType[] = [
  "water",
  "ors_electrolyte",
  "coconut_water",
  "buttermilk",
  "milk",
  "tea",
  "coffee",
] as const;

export const DEFAULT_BEVERAGE_OPTIONS: Readonly<
  Record<HydrationBeverageType, HydrationBeverageOption>
> = {
  water: {
    key: "water",
    label: "Water",
    factor: 1.0,
    sodium_mg: 0,
    potassium_mg: 0,
    reference_ml: 250,
  },
  ors_electrolyte: {
    key: "ors_electrolyte",
    label: "ORS / Electrolyte",
    factor: 1.15,
    sodium_mg: 245,
    potassium_mg: 78,
    reference_ml: 250,
  },
  coconut_water: {
    key: "coconut_water",
    label: "Coconut Water",
    factor: 1.1,
    sodium_mg: 35,
    potassium_mg: 420,
    reference_ml: 250,
  },
  buttermilk: {
    key: "buttermilk",
    label: "Buttermilk",
    factor: 1.05,
    sodium_mg: 140,
    potassium_mg: 290,
    reference_ml: 250,
  },
  milk: {
    key: "milk",
    label: "Milk",
    factor: 1.1,
    sodium_mg: 100,
    potassium_mg: 350,
    reference_ml: 250,
  },
  tea: {
    key: "tea",
    label: "Tea",
    factor: 0.92,
    sodium_mg: 0,
    potassium_mg: 50,
    reference_ml: 250,
  },
  coffee: {
    key: "coffee",
    label: "Coffee",
    factor: 0.9,
    sodium_mg: 0,
    potassium_mg: 95,
    reference_ml: 250,
  },
  custom: {
    key: "custom",
    label: "Custom Beverage",
    factor: 1.0,
    sodium_mg: 0,
    potassium_mg: 0,
    reference_ml: 250,
  },
};

export const DEFAULT_BOTTLE_PRESETS: readonly HydrationPresetItem[] = [
  {
    id: "default_glass_250",
    label: "Glass 250",
    volume_ml: 250,
    beverage_type: "water",
    is_default: true,
    is_custom: false,
  },
  {
    id: "default_bottle_500",
    label: "Bottle 500",
    volume_ml: 500,
    beverage_type: "water",
    is_default: false,
    is_custom: false,
  },
  {
    id: "default_sipper_750",
    label: "Sipper 750",
    volume_ml: 750,
    beverage_type: "water",
    is_default: false,
    is_custom: false,
  },
];
