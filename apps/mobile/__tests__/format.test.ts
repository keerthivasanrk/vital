import {
  formatCalories,
  formatGrams,
  formatHydrationChip,
  formatHydrationMl,
  formatHydrationTotal,
  formatPortionRange,
  formatXP,
  formatXPDelta,
  scalePortionCandidate,
  type PortionCandidate,
} from "@/src/lib/format";

describe("format helpers", () => {
  it("formats calories with locale grouping and non-negative clamping", () => {
    expect(formatCalories(2200, "en-US")).toBe("2,200 kcal");
    expect(formatCalories(125000, "en-IN")).toBe("1,25,000 kcal");
    expect(formatCalories(-45, "en-US")).toBe("0 kcal");
    expect(formatCalories(Number.NaN, "en-US")).toBe("0 kcal");
  });

  it("formats hydration totals in liters and chips in milliliters", () => {
    expect(formatHydrationTotal(2500)).toBe("2.50 L");
    expect(formatHydrationTotal(750)).toBe("0.75 L");
    expect(formatHydrationTotal(-100)).toBe("0.00 L");

    expect(formatHydrationMl(1500, "en-US")).toBe("1,500 ml");
    expect(formatHydrationChip(250, "en-US")).toBe("+250 ml");
    expect(formatHydrationChip(1000, "en-US")).toBe("+1,000 ml");
  });

  it("formats grams and XP labels cleanly", () => {
    expect(formatGrams(120)).toBe("120 g");
    expect(formatGrams(12.34, 1)).toBe("12.3 g");
    expect(formatXP(1500, "en-US")).toBe("1,500 VITAL XP");
    expect(formatXPDelta(50, "en-US")).toBe("+50 XP");
  });

  it("enforces low <= est <= high in formatPortionRange", () => {
    expect(formatPortionRange(120, 150, 180)).toBe("~120–180 g");
    expect(formatPortionRange(200, 150, 100)).toBe("~150–150 g");
    expect(formatPortionRange(-20, 50, 75)).toBe("~0–75 g");
  });

  it("preserves low <= est <= high and >= 20 g minimum when scaling portions", () => {
    const base: PortionCandidate = {
      food_id: "dal-1",
      canonical_name: "Dal Tadka",
      estimated_quantity_g: 100,
      confidence_low_g: 80,
      confidence_high_g: 120,
      calories: 140,
      protein_g: 8,
      carbs_g: 18,
      fat_g: 4,
      detected_label: "dal",
    };

    const down = scalePortionCandidate(base, -50);
    expect(down.estimated_quantity_g).toBe(50);
    expect(down.confidence_low_g).toBeLessThanOrEqual(down.estimated_quantity_g);
    expect(down.estimated_quantity_g).toBeLessThanOrEqual(down.confidence_high_g);
    expect(down.calories).toBe(70);
    expect(down.protein_g).toBe(4);

    const floored = scalePortionCandidate(down, -100);
    expect(floored.estimated_quantity_g).toBe(20);
    expect(floored.confidence_low_g).toBeLessThanOrEqual(floored.estimated_quantity_g);
    expect(floored.estimated_quantity_g).toBeLessThanOrEqual(floored.confidence_high_g);

    const backUp = scalePortionCandidate(floored, 80);
    expect(backUp.estimated_quantity_g).toBe(100);
    expect(backUp.calories).toBe(140);
    expect(backUp.protein_g).toBe(8);
  });
});
