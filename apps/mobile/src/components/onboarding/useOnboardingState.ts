import { useCallback, useEffect, useState } from "react";
import {
  hasConservativeScreeningFlags,
  hydrateOnboardingFromMe,
} from "@/src/components/onboarding/onboardingDraft";
import {
  submitOnboardingStepToApi,
  validateStepBeforeSubmit,
} from "@/src/components/onboarding/onboardingSubmit";
import {
  ALL_FALSE_CONSENTS,
  type OnboardingFormState,
  type OnboardingStepNumber,
} from "@/src/components/onboarding/onboardingTypes";
import { useAuth } from "@/src/context/AuthContext";
import {
  type AuraPlanResponse,
  type CustomizeTargetsResponse,
  type FirstWinChoice,
  type FirstWinResponse,
  vitalClient,
} from "@/src/lib/api";
import { trackTelemetryEvent } from "@/src/lib/telemetry";

function nextStepOf(step: OnboardingStepNumber): OnboardingStepNumber {
  return step < 13 ? ((step + 1) as OnboardingStepNumber) : 13;
}

function prevStepOf(step: OnboardingStepNumber): OnboardingStepNumber {
  return step > 3 ? ((step - 1) as OnboardingStepNumber) : 3;
}

export function useOnboardingState(onComplete: () => void) {
  const { me, refreshMe } = useAuth();
  const userId = me?.id ?? "guest";
  const [hydrated] = useState(() => hydrateOnboardingFromMe(me));
  const [step, setStep] = useState<OnboardingStepNumber>(hydrated.initialStep);
  const [form, setForm] = useState<OnboardingFormState>(hydrated.form);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [auraPlan, setAuraPlan] = useState<AuraPlanResponse | null>(null);
  const [planLoading, setPlanLoading] = useState(hydrated.initialStep === 11);
  const [planError, setPlanError] = useState<string | null>(null);
  const [firstWin, setFirstWin] = useState<FirstWinResponse | null>(null);

  const loadAuraPlan = useCallback(async () => {
    setPlanLoading(true);
    setPlanError(null);
    try {
      const plan = await vitalClient.getAuraPlan();
      setAuraPlan(plan);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : "Could not load your Aura Plan.");
    } finally {
      setPlanLoading(false);
    }
  }, []);

  useEffect(() => {
    if (step !== 11) return;
    let active = true;
    vitalClient
      .getAuraPlan()
      .then((plan) => {
        if (!active) return;
        setAuraPlan(plan);
        setPlanError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPlanError(err instanceof Error ? err.message : "Could not load your Aura Plan.");
      })
      .finally(() => {
        if (active) setPlanLoading(false);
      });
    return () => {
      active = false;
    };
  }, [step]);

  const goBack = useCallback(() => {
    setError(null);
    setStep((prev) => prevStepOf(prev));
  }, []);

  const persistStep = useCallback(
    async (skipped: boolean) => {
      if (saving) return;
      setError(null);

      const validationError = validateStepBeforeSubmit(step, form, skipped);
      if (validationError) {
        setError(validationError);
        return;
      }

      if (step === 10 && skipped) {
        setForm((prev) => ({ ...prev, consents: ALL_FALSE_CONSENTS }));
      }

      setSaving(true);
      try {
        await submitOnboardingStepToApi(step, form, skipped);
        const targetStep = nextStepOf(step);
        if (targetStep === 11) {
          setPlanLoading(true);
          setPlanError(null);
        }
        setStep(targetStep);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save this step.");
      } finally {
        setSaving(false);
      }
    },
    [form, saving, step]
  );

  const customizeTargets = useCallback(
    async (payload: Record<string, number>): Promise<CustomizeTargetsResponse> => {
      const updated = await vitalClient.customizeTargets(payload);
      await loadAuraPlan();
      return updated;
    },
    [loadAuraPlan]
  );

  const claimFirstWin = useCallback(
    async (choice: FirstWinChoice) => {
      if (saving) return;
      setError(null);
      setSaving(true);
      try {
        const res = await vitalClient.claimFirstWin(choice, `first-win-${userId}-${choice}`);
        setFirstWin(res);
        if (res.onboarding_completed) {
          trackTelemetryEvent("onboarding_completed", {
            surface: "onboarding",
            completion_path: "first_win",
            choice,
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not record your First Win.");
      } finally {
        setSaving(false);
      }
    },
    [saving, userId]
  );

  const enterToday = useCallback(async () => {
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      await refreshMe();
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your profile.");
    } finally {
      setSaving(false);
    }
  }, [onComplete, refreshMe, saving]);

  const skipFirstWin = useCallback(async () => {
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      await vitalClient.submitOnboardingStage(
        13,
        {},
        { stepKey: "first_win", skipped: true, finalize: true }
      );
      trackTelemetryEvent("onboarding_completed", {
        surface: "onboarding",
        completion_path: "skipped_first_win",
      });
      await refreshMe();
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not finalize onboarding.");
    } finally {
      setSaving(false);
    }
  }, [onComplete, refreshMe, saving]);

  return {
    step,
    form,
    setForm,
    saving,
    error,
    setError,
    auraPlan,
    planLoading,
    planError,
    loadAuraPlan,
    firstWin,
    conservativeLocal: hasConservativeScreeningFlags(form.screening),
    goBack,
    submitStep: () => void persistStep(false),
    skipStep: () => void persistStep(true),
    customizeTargets,
    claimFirstWin,
    enterToday,
    skipFirstWin,
  };
}
