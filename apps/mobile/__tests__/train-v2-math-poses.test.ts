import { POSE_DIAGRAMS, type PoseKey, resolvePoseSpec } from "@/src/components/train/poseDiagramData";
import {
  computeBarbellPlatesKg,
  formatCountdownClock,
  formatPersonalRecordMetric,
  parseSuggestedTarget,
} from "@/src/lib/trainPlayerMath";

describe("TRAIN v2 player math and 13 PoseKey vector specs", () => {
  it("computes deterministic barbell plate breakdowns and clock formats", () => {
    const emptyBar = computeBarbellPlatesKg(20, 20);
    expect(emptyBar.perSide).toEqual([]);
    expect(emptyBar.achievedKg).toBe(20);

    const load1075 = computeBarbellPlatesKg(107.5, 20);
    // (107.5 - 20) / 2 = 43.75 kg per side -> 20*2 + 2.5*1 + 1.25*1 = 43.75
    expect(load1075.achievedKg).toBe(107.5);
    expect(load1075.remainderKg).toBe(0);
    expect(load1075.perSide).toEqual([
      { weightKg: 20, count: 2 },
      { weightKg: 2.5, count: 1 },
      { weightKg: 1.25, count: 1 },
    ]);

    expect(formatCountdownClock(95)).toBe("01:35");
    expect(formatCountdownClock(-4)).toBe("00:00");
    expect(parseSuggestedTarget("30-60s")).toEqual({ kind: "seconds", value: 30 });
    expect(parseSuggestedTarget("8-12")).toEqual({ kind: "reps", value: 8 });
    expect(formatPersonalRecordMetric("fastest_pace_sec_per_km", 300)).toBe("05:00 /km");
    expect(formatPersonalRecordMetric("hold_seconds", 45)).toBe("45 s");
  });

  it("provides distinct biomechanical SVG specs for all 13 PoseKey values", () => {
    const allKeys: readonly PoseKey[] = [
      "push_plank",
      "pull_hang",
      "squat_hinge",
      "lunge_split",
      "press_overhead",
      "row_pull",
      "core_brace",
      "run_stride",
      "cycle_cadence",
      "yoga_balance",
      "yoga_fold",
      "mobility_rotation",
      "sport_agility",
    ];

    expect(Object.keys(POSE_DIAGRAMS)).toHaveLength(13);
    for (const key of allKeys) {
      const resolved = resolvePoseSpec(key);
      expect(resolved.resolvedKey).toBe(key);
      expect(resolved.spec.segments.length).toBeGreaterThanOrEqual(3);
      expect(resolved.spec.joints.length).toBeGreaterThanOrEqual(2);
    }
    expect(resolvePoseSpec(null).resolvedKey).toBe("core_brace");
  });
});
