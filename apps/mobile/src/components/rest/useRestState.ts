import { useCallback, useState } from "react";
import { useOptionalToast } from "@/src/components/ui/Toast";
import {
  type ReadinessCheckinInput,
  type RecoveryOverviewResponse,
  type RecoveryProtocolItem,
  type RecoverySessionCreateInput,
  type SleepLogCreateInput,
  vitalClient,
} from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";

export const DEFAULT_RECOVERY_PROTOCOLS: Readonly<Record<string, RecoveryProtocolItem>> = {
  box_breathing: {
    key: "box_breathing",
    title: "Box Breathing 4-4-4-4",
    category: "breathwork",
    duration_minutes: 5,
    steps: ["Inhale 4s", "Hold 4s", "Exhale 4s", "Hold 4s"],
  },
  wind_down_478: {
    key: "wind_down_478",
    title: "Evening 4-7-8 Wind-Down",
    category: "breathwork",
    duration_minutes: 6,
    steps: ["Inhale 4s", "Hold 7s", "Exhale 8s"],
  },
  desk_hip_mobility: {
    key: "desk_hip_mobility",
    title: "10-Min Desk & Hip Reset",
    category: "mobility",
    duration_minutes: 10,
    steps: ["90/90 Hip Switches", "Thoracic Openers", "Half-Kneeling Hip Flexor Stretch"],
  },
  post_run_reset: {
    key: "post_run_reset",
    title: "Post-Run Calf & Hamstring Reset",
    category: "mobility",
    duration_minutes: 8,
    steps: ["Wall Calf Stretch", "Standing Hamstring Sweep", "Ankle Circles"],
  },
};

export function useRestState() {
  const toast = useOptionalToast();
  const [overview, setOverview] = useState<RecoveryOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [readinessSheetOpen, setReadinessSheetOpen] = useState(false);
  const [sleepSheetOpen, setSleepSheetOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRest = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await vitalClient.getRecoveryOverview();
      setOverview(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load recovery overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function submitReadiness(payload: ReadinessCheckinInput): Promise<void> {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      triggerHaptic("light");
      await vitalClient.submitReadiness(payload);
      setReadinessSheetOpen(false);
      triggerHaptic("success");
      toast?.showToast({ tone: "success", message: "Morning readiness check-in saved." });
      await loadRest();
    } catch (err) {
      triggerHaptic("warning");
      setErrorMsg(err instanceof Error ? err.message : "Could not save readiness check-in.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitSleep(payload: SleepLogCreateInput): Promise<void> {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      triggerHaptic("light");
      await vitalClient.logSleep(payload);
      setSleepSheetOpen(false);
      triggerHaptic("success");
      toast?.showToast({ tone: "success", message: "Sleep check-in logged." });
      await loadRest();
    } catch (err) {
      triggerHaptic("warning");
      setErrorMsg(err instanceof Error ? err.message : "Could not log sleep entry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function completeProtocolSession(payload: RecoverySessionCreateInput): Promise<void> {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      triggerHaptic("success");
      const res = await vitalClient.logRecoverySession(payload);
      toast?.showToast({
        tone: "success",
        message: `Completed ${res.protocol_title} (${res.duration_minutes} min)`,
      });
      await loadRest();
    } catch (err) {
      triggerHaptic("warning");
      setErrorMsg(err instanceof Error ? err.message : "Could not log recovery session.");
    } finally {
      setSubmitting(false);
    }
  }

  async function activatePlannedRecovery(): Promise<void> {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      triggerHaptic("success");
      const updated = await vitalClient.activatePlannedRecoveryDay(
        "Planned rest day protecting Momentum and Rhythm."
      );
      setOverview(updated);
      toast?.showToast({
        tone: "success",
        message: "Planned Recovery Day active — counts at 100% Momentum.",
      });
    } catch (err) {
      triggerHaptic("warning");
      setErrorMsg(err instanceof Error ? err.message : "Could not activate planned recovery day.");
    } finally {
      setSubmitting(false);
    }
  }

  const protocols = Object.values(
    overview?.protocol_catalog && Object.keys(overview.protocol_catalog).length > 0
      ? overview.protocol_catalog
      : DEFAULT_RECOVERY_PROTOCOLS
  );

  return {
    overview,
    protocols,
    loading,
    submitting,
    readinessSheetOpen,
    setReadinessSheetOpen,
    sleepSheetOpen,
    setSleepSheetOpen,
    errorMsg,
    loadRest,
    submitReadiness,
    submitSleep,
    completeProtocolSession,
    activatePlannedRecovery,
  };
}
