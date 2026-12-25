import Constants, { ExecutionEnvironment } from "expo-constants";
import { vitalClient, type HydrationReminderSchedule } from "@/src/lib/api";
import {
  classifyPaceEffortZone,
  computePaceSecPerKm,
  computeSpeedKmh,
  computeSplitsFromTrackPoints,
  formatPaceMinPerKm,
  haversineKm,
  type TrackPoint,
} from "@/src/lib/runCycleMath";
import {
  computeJointAngleDeg,
  createFormLensState,
  stepFormLensState,
} from "@/src/lib/sensors/formLensMath";
import {
  buildWearableSyncPayload,
  getHealthSyncAvailability,
  isExpoGoRuntime,
  syncWearableFromBridge,
} from "@/src/lib/sensors/healthSyncBridge";
import {
  formatReminderSummary,
  scheduleLocalHydrationReminders,
} from "@/src/lib/sensors/notificationBridge";

describe("Phase 4 runCycleMath, formLensMath, and Expo Go sensor bridges", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("computes accurate Haversine distances, splits, pace formatting, and MET-free zones", () => {
    const p0 = { lat: 12.9716, lng: 77.5946 };
    const p1 = { lat: 12.9806, lng: 77.5946 }; // ~1.001 km north
    expect(haversineKm(p0, p0)).toBe(0);
    expect(haversineKm(p0, p1)).toBeCloseTo(1.001, 2);

    expect(computePaceSecPerKm(5, 1500)).toBe(300);
    expect(computeSpeedKmh(5, 1500)).toBe(12);
    expect(formatPaceMinPerKm(300)).toBe("05:00 /km");
    expect(formatPaceMinPerKm(59.96)).toBe("01:00 /km");
    expect(formatPaceMinPerKm(0)).toBe("--:-- /km");

    const baseTime = 1_700_000_000_000;
    const track: TrackPoint[] = [
      { lat: 12.9716, lng: 77.5946, timestampMs: baseTime },
      { lat: 12.9806, lng: 77.5946, timestampMs: baseTime + 300_000 },
      { lat: 12.9896, lng: 77.5946, timestampMs: baseTime + 620_000 },
      { lat: 12.9932, lng: 77.5946, timestampMs: baseTime + 740_000 },
    ];
    const summary = computeSplitsFromTrackPoints(track, 1);
    expect(summary.totalDistanceKm).toBeCloseTo(2.4, 1);
    expect(summary.splits).toHaveLength(3);
    expect(summary.splits[0].splitNumber).toBe(1);
    expect(summary.splits[0].distanceKm).toBe(1);
    expect(summary.splits[2].distanceKm).toBeCloseTo(0.4, 1);

    expect(
      classifyPaceEffortZone({ activityType: "running", speedKmh: 10, paceSecPerKm: 360 }).zone
    ).toBe("steady");
    expect(
      classifyPaceEffortZone({ activityType: "cycling", speedKmh: 26, paceSecPerKm: 138 }).zone
    ).toBe("tempo");
  });

  it("computes joint angles and counts squat, push-up, and plank reps accurately", () => {
    expect(computeJointAngleDeg({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(90);
    expect(computeJointAngleDeg({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 0, y: -1 })).toBe(180);
    expect(computeJointAngleDeg({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(0);

    // Shallow bend must not count a squat rep; full depth -> lockout must count 1 rep
    let sq = createFormLensState("squat");
    sq = stepFormLensState(sq, { hip: { x: 0, y: 0 }, knee: { x: 0, y: 1 }, ankle: { x: 1, y: 2 } }); // ~135 deg
    sq = stepFormLensState(sq, { hip: { x: 0, y: 2 }, knee: { x: 0, y: 1 }, ankle: { x: 0, y: 0 } }); // 180 deg
    expect(sq.repCount).toBe(0);

    sq = stepFormLensState(sq, { hip: { x: 1, y: 1 }, knee: { x: 0, y: 1 }, ankle: { x: 0, y: 0 } }); // 90 deg bottom
    expect(sq.phase).toBe("bottom");
    sq = stepFormLensState(sq, { hip: { x: 0, y: 2 }, knee: { x: 0, y: 1 }, ankle: { x: 0, y: 0 } }); // 180 deg top
    expect(sq.repCount).toBe(1);

    let pu = createFormLensState("pushup");
    pu = stepFormLensState(pu, { shoulder: { x: 1, y: 1 }, elbow: { x: 0, y: 1 }, wrist: { x: 0, y: 0 } }); // 90 deg
    pu = stepFormLensState(pu, { shoulder: { x: 0, y: 2 }, elbow: { x: 0, y: 1 }, wrist: { x: 0, y: 0 } }); // 180 deg
    expect(pu.repCount).toBe(1);

    let plank = createFormLensState("plank");
    plank = stepFormLensState(
      plank,
      { shoulder: { x: 0, y: 1 }, hip: { x: 1, y: 1 }, ankle: { x: 2, y: 1 } },
      2.5
    );
    expect(plank.phase).toBe("holding");
    expect(plank.holdSeconds).toBe(2.5);
  });

  it("guards Expo Go runtime cleanly and builds wearable sync payloads", async () => {
    const constantsMutable = Constants as unknown as { executionEnvironment?: ExecutionEnvironment };
    const origEnv = constantsMutable.executionEnvironment;

    constantsMutable.executionEnvironment = ExecutionEnvironment.StoreClient;
    expect(isExpoGoRuntime()).toBe(true);
    const expoGoAvail = getHealthSyncAvailability();
    expect(expoGoAvail.expoGo).toBe(true);
    expect(expoGoAvail.requiresDevBuild).toBe(true);
    expect(expoGoAvail.canUseNativeBridge).toBe(false);

    constantsMutable.executionEnvironment = ExecutionEnvironment.Standalone;
    expect(isExpoGoRuntime()).toBe(false);
    constantsMutable.executionEnvironment = origEnv;

    const payload = buildWearableSyncPayload("manual_bridge", [
      { externalId: "sync-1", dataKind: "running", durationMinutes: 30, distanceKm: 5.2, steps: 6100 },
      { dataKind: "sleep", sleepHours: 7.5, quality1To5: 4, recordedAt: "2026-12-25T02:00:00Z" },
    ]);
    expect(payload.provider).toBe("manual_bridge");
    expect(payload.items).toHaveLength(2);
    expect(payload.items[1].external_id).toBe("manual_bridge:sleep:2026-12-25T02:00:00Z");

    const syncSpy = jest.spyOn(vitalClient, "syncWearableEvents").mockResolvedValue({
      provider: "manual_bridge",
      synced_count: 2,
      deduped_count: 0,
      xp_awarded_total: 25,
      verification_tier: "T1_SENSOR",
      events: [],
    });
    const res = await syncWearableFromBridge("manual_bridge", [
      { externalId: "sync-1", dataKind: "running", durationMinutes: 30, distanceKm: 5.2 },
    ]);
    expect(syncSpy).toHaveBeenCalledTimes(1);
    expect(res.verification_tier).toBe("T1_SENSOR");
  });

  it("formats smart hydration reminder suppression reasons without raw enums", async () => {
    const suppressedSched: HydrationReminderSchedule = {
      date: "2026-12-25",
      timezone: "Asia/Kolkata",
      logged_ml: 750,
      effective_logged_ml: 800,
      target_ml: 2500,
      enabled: true,
      scheduled_times: [],
      next_reminder_time: null,
      suppressed: true,
      suppressed_reasons: ["recent_log_cooldown", "quiet_hours_active"],
      post_workout_boost: true,
      post_workout_boost_note: "Sip steadily post-run.",
      daily_cap: 4,
      quiet_hours: { start: "22:30", end: "07:00" },
      cooldown_minutes: 90,
      remaining_ml: 1700,
    };

    const summary = formatReminderSummary(suppressedSched);
    expect(summary.skipReasonLabels).toContain("Paused briefly after your recent sip");
    expect(summary.skipReasonLabels).toContain("Paused during quiet hours");
    const syncRes = await scheduleLocalHydrationReminders(suppressedSched);
    expect(syncRes.scheduledCount).toBe(0);
    expect(syncRes.mode).toBe("suppressed");

    const activeRes = await scheduleLocalHydrationReminders({
      ...suppressedSched,
      suppressed: false,
      suppressed_reasons: [],
      scheduled_times: ["14:00", "16:00"],
      next_reminder_time: "14:00",
    });
    expect(activeRes.scheduledCount).toBe(2);
    expect(activeRes.summary).toContain("14:00");
  });
});
