import * as SecureStore from "expo-secure-store";
import type { OfflineCatalogPayload } from "@/src/lib/api/fitnessNutritionPhase3Types";
import {
  computeDraftMealTotals,
  computeMealItemNutrition,
  filterOfflineFoods,
  resolveOfflineUnitToGrams,
} from "@/src/lib/mealBuilderMath";
import {
  clearOfflineCatalogCache,
  getCachedOfflineCatalog,
  loadOfflineCatalog,
  saveOfflineCatalog,
  syncOfflineCatalogIfStale,
} from "@/src/lib/offlineFoodCache";
import {
  SAMPLE_CATALOG,
  SAMPLE_FOODS,
  makeTestFood,
} from "@/__tests__/fixtures/offlineCatalogFixture";

describe("mealBuilderMath and offlineFoodCache", () => {
  afterEach(async () => {
    await clearOfflineCatalogCache();
    jest.restoreAllMocks();
  });

  it("searches offline foods across curd/dahi/thayir and enforces jain_only filter", () => {
    for (const q of ["curd", "dahi", "thayir", "thair"]) {
      const hits = filterOfflineFoods(SAMPLE_CATALOG, q);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0]?.id).toBe("food-curd");
    }

    const jainHits = filterOfflineFoods(SAMPLE_CATALOG, "", { jain_only: true });
    expect(jainHits.map((f) => f.id)).toEqual(["food-curd", "food-roti"]);

    const fastingHits = filterOfflineFoods(SAMPLE_CATALOG, "", { fasting_ok: true });
    expect(fastingHits.map((f) => f.id)).toEqual(["food-curd"]);
  });

  it("resolves custom utensil overrides, added oil, cooking richness, and shared servings accurately", () => {
    const [curd, dal, roti] = SAMPLE_FOODS;

    const defaultKatori = resolveOfflineUnitToGrams({
      quantity: 1,
      unit: "small_katori",
      food: curd,
      densities: SAMPLE_CATALOG.densities,
    });
    expect(defaultKatori.grams).toBeCloseTo(124.8, 1);

    const customKatori = resolveOfflineUnitToGrams({
      quantity: 1,
      unit: "small_katori",
      food: curd,
      densities: SAMPLE_CATALOG.densities,
      customUtensils: { small_katori: 150 },
    });
    expect(customKatori.grams).toBe(156);
    expect(customKatori.basis).toBe("custom_utensil:small_katori");

    const dalWithOil = computeMealItemNutrition(
      { food: dal, unit: "small_katori", serving_count: 1, added_oil_g: 10 },
      { densities: SAMPLE_CATALOG.densities, custom_utensils: { small_katori: 150 } }
    );
    expect(dalWithOil.quantity_g).toBe(123);
    expect(dalWithOil.calories).toBeCloseTo(233.54, 1);
    expect(dalWithOil.fat_g).toBeCloseTo(13.69, 1);

    const sharedTotals = computeDraftMealTotals(
      [
        { food: dal, unit: "small_katori", serving_count: 2, added_oil_g: 10 },
        { food: roti, unit: "roti", serving_count: 4, added_oil_g: 0 },
      ],
      {
        shared_servings: 2,
        consumed_fraction: 0.5,
        cooking_richness: "restaurant_rich",
        densities: SAMPLE_CATALOG.densities,
      }
    );
    expect(sharedTotals.scale_factor).toBe(0.25);
    expect(sharedTotals.items[0]?.quantity_g).toBeCloseTo(49.2, 1);
    expect(sharedTotals.items[0]?.added_oil_g).toBe(2.5);
    expect(sharedTotals.items[1]?.quantity_g).toBe(40);
    expect(sharedTotals.total_calories).toBeGreaterThan(180);
  });

  it("saves and loads chunked offline catalog in SecureStore and skips stale-free rewrites", async () => {
    const store = new Map<string, string>();
    jest.spyOn(SecureStore, "setItemAsync").mockImplementation(async (k, v) => {
      store.set(k, v);
    });
    jest.spyOn(SecureStore, "getItemAsync").mockImplementation(async (k) => store.get(k) ?? null);
    jest.spyOn(SecureStore, "deleteItemAsync").mockImplementation(async (k) => {
      store.delete(k);
    });

    const largeCatalog: OfflineCatalogPayload = {
      ...SAMPLE_CATALOG,
      version: "v3-125-chunked",
      foods: Array.from({ length: 40 }, (_, i) =>
        makeTestFood({ id: `food-${i}`, canonical_name: `Sample Dish ${i}`, aliases: [`alias ${i}`] })
      ),
    };

    await saveOfflineCatalog(largeCatalog);
    const meta = JSON.parse(store.get("vital_offline_food_catalog_meta") ?? "{}") as {
      totalChunks: number;
      version: string;
    };
    expect(meta.version).toBe("v3-125-chunked");
    expect(meta.totalChunks).toBeGreaterThan(3);
    for (let i = 0; i < meta.totalChunks; i += 1) {
      expect((store.get(`vital_offline_food_catalog_c_${i}`) ?? "").length).toBeLessThanOrEqual(1800);
    }

    expect(getCachedOfflineCatalog()?.version).toBe("v3-125-chunked");
    const loaded = await loadOfflineCatalog({ bypassMemory: true });
    expect(loaded?.foods.length).toBe(40);
    expect(loaded?.foods[0]?.canonical_name).toBe("Sample Dish 0");

    const setSpy = jest.spyOn(SecureStore, "setItemAsync");
    setSpy.mockClear();
    const syncedSame = await syncOfflineCatalogIfStale(async () => largeCatalog);
    expect(syncedSame?.version).toBe("v3-125-chunked");
    expect(setSpy).not.toHaveBeenCalled();

    const offlineFallback = await syncOfflineCatalogIfStale(async () => {
      throw new Error("Network offline");
    });
    expect(offlineFallback?.version).toBe("v3-125-chunked");
  });

  it("completes 125-food search and live meal calculation in < 100 ms", () => {
    const bigFoods = Array.from({ length: 125 }, (_, i) =>
      makeTestFood({
        id: `f-${i}`,
        canonical_name: i === 60 ? "Curd (Dahi)" : `Indian Dish ${i}`,
        aliases: i === 60 ? ["dahi", "thayir"] : [`dish-${i}`, `khana-${i}`],
      })
    );
    const bigCatalog: OfflineCatalogPayload = { ...SAMPLE_CATALOG, foods: bigFoods };
    const start = performance.now();
    const hits = filterOfflineFoods(bigCatalog, "thayir", { jain_only: false, limit: 20 });
    const totals = computeDraftMealTotals(
      hits.slice(0, 5).map((food) => ({ food, unit: "medium_bowl", serving_count: 1, added_oil_g: 5 })),
      { shared_servings: 2, consumed_fraction: 1, cooking_richness: "standard", densities: bigCatalog.densities }
    );
    const elapsedMs = performance.now() - start;
    expect(hits[0]?.id).toBe("f-60");
    expect(totals.total_calories).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(100);
  });
});
