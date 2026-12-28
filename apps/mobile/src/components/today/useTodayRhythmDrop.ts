import { useCallback, useState } from "react";
import { useOptionalToast } from "@/src/components/ui/Toast";
import {
  type DailyDropStatusResponse,
  type RhythmSummaryResponse,
  vitalClient,
} from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";

function safeOptionalCall<T>(call?: () => Promise<T> | undefined): Promise<T | null> {
  try {
    const maybe = call?.();
    return maybe && typeof maybe.catch === "function" ? maybe.catch(() => null) : Promise.resolve(null);
  } catch {
    return Promise.resolve(null);
  }
}

export function useTodayRhythmDrop() {
  const toast = useOptionalToast();
  const [rhythm, setRhythm] = useState<RhythmSummaryResponse | null>(null);
  const [dailyDrop, setDailyDrop] = useState<DailyDropStatusResponse | null>(null);
  const [applyingRecoveryPass, setApplyingRecoveryPass] = useState(false);
  const [claimingDailyDrop, setClaimingDailyDrop] = useState(false);
  const [extraError, setExtraError] = useState<string | null>(null);

  const loadRhythmAndDrop = useCallback(async () => {
    const [rhythmRes, dropRes] = await Promise.all([
      safeOptionalCall(() => vitalClient.getRhythm?.()),
      safeOptionalCall(() => vitalClient.getDailyDrop?.()),
    ]);
    if (rhythmRes) setRhythm(rhythmRes);
    if (dropRes) setDailyDrop(dropRes);
  }, []);

  async function handleUseRecoveryPass(onAfterApply?: () => Promise<void>): Promise<void> {
    if (applyingRecoveryPass) return;
    setApplyingRecoveryPass(true);
    setExtraError(null);
    try {
      const updated = await vitalClient.useRecoveryPass();
      setRhythm(updated);
      triggerHaptic("success");
      toast?.showToast({ tone: "success", message: "Recovery Pass applied — Rhythm protected." });
      await onAfterApply?.();
    } catch (err) {
      setExtraError(err instanceof Error ? err.message : "Could not apply Recovery Pass.");
    } finally {
      setApplyingRecoveryPass(false);
    }
  }

  async function handleClaimDailyDrop(onAfterClaim?: () => Promise<void>): Promise<void> {
    if (claimingDailyDrop) return;
    setClaimingDailyDrop(true);
    setExtraError(null);
    try {
      const res = await vitalClient.claimDailyDrop();
      setDailyDrop((prev) => ({
        enabled: true,
        local_date: res.local_date,
        eligible: false,
        completed_logs_today: prev?.completed_logs_today ?? 1,
        claimed_today: true,
        xp_reward: res.xp_awarded,
        claim: {
          id: "claimed",
          local_date: res.local_date,
          drop_kind: res.drop_kind,
          reward_code: null,
          xp_awarded: res.xp_awarded,
          created_at: new Date().toISOString(),
        },
      }));
      triggerHaptic("success");
      toast?.showToast({ tone: "success", message: `Daily Drop earned (+${res.xp_awarded} XP)` });
      await onAfterClaim?.();
    } catch (err) {
      setExtraError(err instanceof Error ? err.message : "Could not claim Daily Drop.");
    } finally {
      setClaimingDailyDrop(false);
    }
  }

  return {
    rhythm,
    dailyDrop,
    applyingRecoveryPass,
    claimingDailyDrop,
    extraError,
    loadRhythmAndDrop,
    handleUseRecoveryPass,
    handleClaimDailyDrop,
  };
}
