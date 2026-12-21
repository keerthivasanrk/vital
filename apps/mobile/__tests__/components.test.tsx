import React, { useState } from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { resolveWorkoutVerifyActivityType } from "@/app/train";
import { MealConfirmList } from "@/src/components/camera/MealConfirmList";
import { PlanProposalSheet } from "@/src/components/train/PlanProposalSheet";
import { DemoBadge } from "@/src/components/ui/DemoBadge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { getSwitchColors, SettingsRow } from "@/src/components/ui/SettingsRow";
import { ThemeProvider } from "@/src/context/ThemeContext";
import type { WorkoutPlanProposalResponse } from "@/src/lib/api";
import { scalePortionCandidate, type PortionCandidate } from "@/src/lib/format";
import { DARK_PALETTE, LIGHT_PALETTE } from "@/src/theme/tokens";

function hexToRgb(hex: string): readonly [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function luminance(hex: string): number {
  const channels = hexToRgb(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function ControlledSwitchHarness({ onChanged }: { readonly onChanged: (val: boolean) => void }) {
  const [val, setVal] = useState(false);
  return (
    <SettingsRow
      title="Health Data Processing (DPDP)"
      switchValue={val}
      onSwitchChange={(next) => {
        setVal(next);
        onChanged(next);
      }}
    />
  );
}

function WeightStepperHarness() {
  const [candidates, setCandidates] = useState<readonly PortionCandidate[]>([
    {
      food_id: "dal-1",
      canonical_name: "Dal Tadka",
      estimated_quantity_g: 30,
      confidence_low_g: 24,
      confidence_high_g: 36,
      calories: 100,
      protein_g: 10,
      detected_label: "dal",
      base_quantity_g: 30,
      base_calories: 100,
      base_protein_g: 10,
    },
  ]);

  return (
    <MealConfirmList
      candidates={candidates}
      cookingRichness="standard"
      isDemo={false}
      onAdjustWeight={(idx, deltaG) =>
        setCandidates((prev) =>
          prev.map((item, i) => (i === idx ? scalePortionCandidate(item, deltaG) : item))
        )
      }
    />
  );
}

describe("UI components and accessibility contracts", () => {
  it("renders DemoBadge only when visible", async () => {
    const { getByText, rerender, queryByText } = await render(
      <ThemeProvider>
        <DemoBadge visible />
      </ThemeProvider>
    );
    expect(getByText("Demo estimate")).toBeTruthy();

    await rerender(
      <ThemeProvider>
        <DemoBadge visible={false} />
      </ThemeProvider>
    );
    expect(queryByText("Demo estimate")).toBeNull();
  });

  it("renders EmptyState and fires its action button", async () => {
    const onAction = jest.fn();
    const { getByText } = await render(
      <ThemeProvider>
        <EmptyState
          title="No workouts today"
          description="Pick a style to preview a workout plan."
          actionLabel="Preview Plan"
          onAction={onAction}
        />
      </ThemeProvider>
    );

    expect(getByText("No workouts today")).toBeTruthy();
    await fireEvent.press(getByText("Preview Plan"));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("renders ErrorBanner with alert role and retry callback", async () => {
    const onRetry = jest.fn();
    const { getByRole, getByText } = await render(
      <ThemeProvider>
        <ErrorBanner message="Network timeout" onRetry={onRetry} />
      </ThemeProvider>
    );

    expect(getByRole("alert")).toBeTruthy();
    expect(getByText("Network timeout")).toBeTruthy();
    await fireEvent.press(getByText("Retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("ensures Switch off-state contrast tokens and handles SettingsRow toggle", async () => {
    const darkSwitch = getSwitchColors(DARK_PALETTE);
    const lightSwitch = getSwitchColors(LIGHT_PALETTE);

    expect(darkSwitch.trackColor.false).not.toBe(DARK_PALETTE.surface);
    expect(lightSwitch.trackColor.false).not.toBe(LIGHT_PALETTE.surface);
    expect(contrastRatio(darkSwitch.thumbColor, darkSwitch.trackColor.false)).toBeGreaterThanOrEqual(
      3
    );
    expect(
      contrastRatio(lightSwitch.thumbColor, lightSwitch.trackColor.false)
    ).toBeGreaterThanOrEqual(3);
    expect(
      contrastRatio(darkSwitch.trackColor.false, DARK_PALETTE.surfaceElevated)
    ).toBeGreaterThanOrEqual(3);
    expect(
      contrastRatio(lightSwitch.trackColor.false, LIGHT_PALETTE.surfaceElevated)
    ).toBeGreaterThanOrEqual(3);

    const onSwitchChange = jest.fn();
    const { getByLabelText } = await render(
      <ThemeProvider>
        <ControlledSwitchHarness onChanged={onSwitchChange} />
      </ThemeProvider>
    );

    const sw = getByLabelText("Health Data Processing (DPDP)");
    expect(sw.props.tintColor ?? sw.props.trackColorForFalse).toBe(darkSwitch.trackColor.false);
    expect(sw.props.thumbTintColor).toBe(darkSwitch.thumbColor);
    await fireEvent(sw, "change", { nativeEvent: { value: true } });
    expect(onSwitchChange).toHaveBeenCalledWith(true);
  });

  it("keeps camera-verify portion stepper within >= 20 g floor and low <= est <= high", async () => {
    const { getByLabelText, getByText } = await render(
      <ThemeProvider>
        <WeightStepperHarness />
      </ThemeProvider>
    );

    const decBtn = getByLabelText("Decrease Dal Tadka portion by 25 grams");
    const incBtn = getByLabelText("Increase Dal Tadka portion by 25 grams");

    await fireEvent.press(decBtn);
    expect(getByText(/Est\. 20 g \(~16–24 g\)/)).toBeTruthy();

    await fireEvent.press(decBtn);
    expect(getByText(/Est\. 20 g \(~16–24 g\)/)).toBeTruthy();

    await fireEvent.press(incBtn);
    expect(getByText(/Est\. 45 g \(~36–54 g\) · ~150 kcal · 15 g P/)).toBeTruthy();
  });

  it("renders workout plan proposal diff and maps training styles for camera verification", async () => {
    expect(resolveWorkoutVerifyActivityType("home")).toBe("home_workout");
    expect(resolveWorkoutVerifyActivityType("cardio")).toBe("running");
    expect(resolveWorkoutVerifyActivityType("calisthenics")).toBe("calisthenics");
    expect(resolveWorkoutVerifyActivityType("gym")).toBe("gym");

    const proposal: WorkoutPlanProposalResponse = {
      status: "proposal",
      applied: false,
      proposal: {
        title: "Home Strength 4-Day",
        primary_objective: "muscle_building",
        training_style: "home",
        weekly_days: 4,
        session_minutes: 35,
        plan_structure: [
          {
            day: 1,
            focus: "Upper Body Push",
            exercises: [{ name: "Push-ups", sets: 3, reps: "10-12" }],
          },
        ],
      },
      diff: {
        replaces_plan_id: "plan-1",
        replaces_plan_title: "Gym Split",
        previous_training_style: "gym",
        new_training_style: "home",
        previous_weekly_days: 3,
        new_weekly_days: 4,
        cancels_today_session_ids: ["sess-1"],
      },
    };
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    const { getByText } = await render(
      <ThemeProvider>
        <PlanProposalSheet
          proposal={proposal}
          confirming={false}
          errorMsg={null}
          onConfirm={onConfirm}
          onClose={onClose}
        />
      </ThemeProvider>
    );

    expect(getByText("Home Strength 4-Day")).toBeTruthy();
    expect(getByText("Push-ups")).toBeTruthy();
    expect(getByText(/Replaces active plan: Gym Split/)).toBeTruthy();
    await fireEvent.press(getByText("Confirm & Apply"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
