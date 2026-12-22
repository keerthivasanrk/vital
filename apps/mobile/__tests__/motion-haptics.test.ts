import * as Haptics from "expo-haptics";
import {
  setHapticsRuntimeConfig,
  triggerHaptic,
} from "@/src/lib/haptics";
import {
  getMotionDuration,
  getStaggerDelay,
  MOTION_DURATION,
  MOTION_SPRINGS,
  STAGGER_STEP_MS,
} from "@/src/lib/motion";

describe("Aura motion tokens and gated semantic haptics", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setHapticsRuntimeConfig({ enabled: true, reducedMotion: false });
  });

  it("computes stagger delays and motion durations while respecting reducedMotion", () => {
    expect(MOTION_DURATION).toEqual({ fast: 120, normal: 200, slow: 320 });
    expect(MOTION_SPRINGS.snappy.damping).toBe(18);
    expect(STAGGER_STEP_MS).toBeLessThanOrEqual(40);

    expect(getStaggerDelay(0, false)).toBe(0);
    expect(getStaggerDelay(3, false)).toBe(3 * STAGGER_STEP_MS);
    expect(getStaggerDelay(-2, false)).toBe(0);
    expect(getStaggerDelay(Number.NaN, false)).toBe(0);
    expect(getStaggerDelay(4, true)).toBe(0);

    expect(getMotionDuration("normal", false)).toBe(200);
    expect(getMotionDuration("normal", true)).toBe(0);
  });

  it("gates semantic haptics on enabled flag and softens intensity under reducedMotion", () => {
    const impactSpy = jest.spyOn(Haptics, "impactAsync").mockResolvedValue();
    const notifySpy = jest.spyOn(Haptics, "notificationAsync").mockResolvedValue();
    const selectSpy = jest.spyOn(Haptics, "selectionAsync").mockResolvedValue();

    setHapticsRuntimeConfig({ enabled: true, reducedMotion: false });
    triggerHaptic("selection");
    triggerHaptic("light");
    triggerHaptic("medium");
    triggerHaptic("success");
    triggerHaptic("warning");
    triggerHaptic("levelUp");

    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(impactSpy).toHaveBeenNthCalledWith(1, Haptics.ImpactFeedbackStyle.Light);
    expect(impactSpy).toHaveBeenNthCalledWith(2, Haptics.ImpactFeedbackStyle.Medium);
    expect(impactSpy).toHaveBeenNthCalledWith(3, Haptics.ImpactFeedbackStyle.Heavy);
    expect(notifySpy).toHaveBeenNthCalledWith(1, Haptics.NotificationFeedbackType.Success);
    expect(notifySpy).toHaveBeenNthCalledWith(2, Haptics.NotificationFeedbackType.Warning);

    jest.clearAllMocks();
    setHapticsRuntimeConfig({ enabled: true, reducedMotion: true });
    triggerHaptic("medium");
    triggerHaptic("levelUp");
    expect(impactSpy).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
    expect(selectSpy).toHaveBeenCalledTimes(1);

    jest.clearAllMocks();
    setHapticsRuntimeConfig({ enabled: false, reducedMotion: false });
    triggerHaptic("light");
    triggerHaptic("success");
    triggerHaptic("levelUp");
    expect(impactSpy).not.toHaveBeenCalled();
    expect(notifySpy).not.toHaveBeenCalled();
    expect(selectSpy).not.toHaveBeenCalled();
  });
});
