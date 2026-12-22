import React from "react";
import { OnboardingBodyStep } from "@/src/components/onboarding/OnboardingBodyStep";
import { OnboardingConsentsStep } from "@/src/components/onboarding/OnboardingConsentsStep";
import { OnboardingFirstWinStep } from "@/src/components/onboarding/OnboardingFirstWinStep";
import { OnboardingFoodStep } from "@/src/components/onboarding/OnboardingFoodStep";
import { OnboardingGoalStep } from "@/src/components/onboarding/OnboardingGoalStep";
import { OnboardingLifestyleStep } from "@/src/components/onboarding/OnboardingLifestyleStep";
import { OnboardingModalitiesStep } from "@/src/components/onboarding/OnboardingModalitiesStep";
import { OnboardingPermissionsStep } from "@/src/components/onboarding/OnboardingPermissionsStep";
import { OnboardingPlanRevealStep } from "@/src/components/onboarding/OnboardingPlanRevealStep";
import { OnboardingRemindersStep } from "@/src/components/onboarding/OnboardingRemindersStep";
import { OnboardingScreeningStep } from "@/src/components/onboarding/OnboardingScreeningStep";
import { useOnboardingState } from "@/src/components/onboarding/useOnboardingState";

export interface OnboardingFlowProps {
  readonly onComplete: () => void;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled onboarding step: ${String(value)}`);
}

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const state = useOnboardingState(onComplete);
  const { step, form, setForm, saving, error } = state;

  switch (step) {
    case 3:
      return (
        <OnboardingGoalStep
          value={form.goal}
          onChange={(goal) => setForm((prev) => ({ ...prev, goal }))}
          error={error}
          saving={saving}
          onNext={state.submitStep}
          onSkip={state.skipStep}
        />
      );
    case 4:
      return (
        <OnboardingModalitiesStep
          value={form.modalities}
          onChange={(modalities) => setForm((prev) => ({ ...prev, modalities }))}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onNext={state.submitStep}
          onSkip={state.skipStep}
        />
      );
    case 5:
      return (
        <OnboardingBodyStep
          value={form.body}
          onChange={(body) => setForm((prev) => ({ ...prev, body }))}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onNext={state.submitStep}
          onSkip={state.skipStep}
        />
      );
    case 6:
      return (
        <OnboardingLifestyleStep
          value={form.lifestyle}
          onChange={(lifestyle) => setForm((prev) => ({ ...prev, lifestyle }))}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onNext={state.submitStep}
          onSkip={state.skipStep}
        />
      );
    case 7:
      return (
        <OnboardingFoodStep
          value={form.food}
          onChange={(food) => setForm((prev) => ({ ...prev, food }))}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onNext={state.submitStep}
          onSkip={state.skipStep}
        />
      );
    case 8:
      return (
        <OnboardingScreeningStep
          value={form.screening}
          onChange={(screening) => setForm((prev) => ({ ...prev, screening }))}
          conservativeActive={state.conservativeLocal}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onNext={state.submitStep}
          onSkip={state.skipStep}
        />
      );
    case 9:
      return (
        <OnboardingRemindersStep
          value={form.reminders}
          onChange={(reminders) => setForm((prev) => ({ ...prev, reminders }))}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onNext={state.submitStep}
          onSkip={state.skipStep}
        />
      );
    case 10:
      return (
        <OnboardingConsentsStep
          value={form.consents}
          onChange={(consents) => setForm((prev) => ({ ...prev, consents }))}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onNext={state.submitStep}
          onSkipOptional={state.skipStep}
        />
      );
    case 11:
      return (
        <OnboardingPlanRevealStep
          plan={state.auraPlan}
          planLoading={state.planLoading}
          planError={state.planError}
          onReloadPlan={() => void state.loadAuraPlan()}
          onCustomizeTargets={state.customizeTargets}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onNext={state.submitStep}
        />
      );
    case 12:
      return (
        <OnboardingPermissionsStep
          value={form.permissions}
          onChange={(permissions) => setForm((prev) => ({ ...prev, permissions }))}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onNext={state.submitStep}
          onSkip={state.skipStep}
        />
      );
    case 13:
      return (
        <OnboardingFirstWinStep
          firstWin={state.firstWin}
          error={error}
          saving={saving}
          onBack={state.goBack}
          onClaimFirstWin={(choice) => void state.claimFirstWin(choice)}
          onEnterToday={() => void state.enterToday()}
          onSkip={() => void state.skipFirstWin()}
        />
      );
    default:
      return assertNever(step);
  }
}
