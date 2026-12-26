import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { ToastProvider } from "@/src/components/ui/Toast";
import { VitaActionPreviewCard } from "@/src/components/vita/VitaActionPreviewCard";
import { VitaChatMessages } from "@/src/components/vita/VitaChatMessages";
import { VitaRichCards } from "@/src/components/vita/VitaRichCards";
import { ThemeProvider } from "@/src/context/ThemeContext";
import type { CoachActionPreview, CoachRichCard } from "@/src/lib/api";
import { SAMPLE_PREVIEW, SAMPLE_SAFETY_CRISIS_RESPONSE } from "./fixtures/vitaV2Fixtures";

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function renderWithTheme(node: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <ThemeProvider>
        <ToastProvider>{node}</ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe("VitaSafetyCard, VitaRichCards, and VitaActionPreviewCard Edit flow", () => {
  it("renders VitaSafetyCard with Tele-MANAS 14416 and 1-800-891-4416 for crisis escalation", async () => {
    const onNavigate = jest.fn();
    const view = await renderWithTheme(
      <VitaChatMessages
        messages={[
          {
            id: "msg-safe",
            role: "assistant",
            text: SAMPLE_SAFETY_CRISIS_RESPONSE.reply,
            richCards: SAMPLE_SAFETY_CRISIS_RESPONSE.rich_cards,
            safetyEscalation: SAMPLE_SAFETY_CRISIS_RESPONSE.safety_escalation,
          },
        ]}
        memories={[]}
        busyPreviewId={null}
        onConfirmPreview={jest.fn()}
        onEditPreview={jest.fn()}
        onCancelPreview={jest.fn()}
        onUndoPreview={jest.fn()}
        onRetryPrompt={jest.fn()}
        onNavigate={onNavigate}
        onOpenMemoryManager={jest.fn()}
      />
    );

    expect(view.getByTestId("vita-safety-card")).toBeTruthy();
    expect(view.getByTestId("vita-conservative-badge")).toBeTruthy();
    expect(view.getByText("24/7 Support · Tele-MANAS")).toBeTruthy();
    expect(view.getByText("Call Tele-MANAS 14416")).toBeTruthy();
    expect(view.getByText(/Toll-free 24\/7 support: 14416 · 1-800-891-4416/)).toBeTruthy();

    await fireEvent.press(view.getByTestId("vita-safety-refs-btn"));
    expect(onNavigate).toHaveBeenCalledWith("/scientific-references");
  });

  it("edits ActionPreview payload values inside modal before committing", async () => {
    const onConfirm = jest.fn();
    const onEdit = jest.fn();

    function PreviewHarness() {
      const [pv, setPv] = React.useState<CoachActionPreview>(SAMPLE_PREVIEW);
      return (
        <VitaActionPreviewCard
          preview={pv}
          onConfirm={onConfirm}
          onEdit={(id, nextPayload, nextTitle) => {
            onEdit(id, nextPayload, nextTitle);
            setPv((cur) => ({ ...cur, payload: nextPayload, title: nextTitle }));
          }}
          onCancel={jest.fn()}
          onUndo={jest.fn()}
        />
      );
    }

    const view = await renderWithTheme(<PreviewHarness />);
    expect(view.getByText(/1850 kcal/)).toBeTruthy();

    await fireEvent.press(view.getByTestId("vita-preview-edit-pv-1"));
    await fireEvent.changeText(view.getByTestId("vita-edit-title-input"), "Gentle Fuel Goal");
    await fireEvent.changeText(view.getByTestId("vita-edit-target-input"), "1950");
    await fireEvent.changeText(view.getByTestId("vita-edit-protein-input"), "140");
    await fireEvent.press(view.getByTestId("vita-edit-save-btn"));

    await waitFor(() =>
      expect(onEdit).toHaveBeenCalledWith(
        "pv-1",
        { calorie_target_kcal: 1950, protein_g: 140 },
        "Gentle Fuel Goal"
      )
    );
    expect(view.getByText("Gentle Fuel Goal")).toBeTruthy();
    expect(view.getByText(/1950 kcal/)).toBeTruthy();

    await fireEvent.press(view.getByTestId("vita-preview-confirm-pv-1"));
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "pv-1",
        title: "Gentle Fuel Goal",
        payload: { calorie_target_kcal: 1950, protein_g: 140 },
      })
    );
  });

  it("renders WorkoutCard, BattleCard, ReminderCard, PlanDiffCard, and ChartCard routes cleanly", async () => {
    const onNavigate = jest.fn();
    const cards: readonly CoachRichCard[] = [
      {
        card_type: "WorkoutCard",
        title: "Calisthenics Push",
        training_style: "calisthenics",
        status: "planned",
        suggest_deload: false,
        progression_recommendations: [],
      },
      {
        card_type: "BattleCard",
        preview_id: "pv-b1",
        title: "7-Day Consistency",
        category: "consistency",
        duration_days: 7,
        status: "pending",
      },
      {
        card_type: "ReminderCard",
        preview_id: "pv-r1",
        title: "Hydration Nudge",
        scheduled_time: "15:00",
        category: "hydration",
        status: "pending",
      },
      {
        card_type: "PlanDiffCard",
        preview_id: "pv-p1",
        action_type: "update_targets",
        title: "Target Update",
        summary: "Adjusted protein safely.",
        status: "committed",
      },
      {
        card_type: "ChartCard",
        title: "Wellness Trends",
        chart_kind: "wellness_trends",
        no_numbers_mode: false,
        summary: { sleep_avg_hours: 7.4, readiness: { band: "steady", score: 78 } },
      },
    ];

    const view = await renderWithTheme(<VitaRichCards cards={cards} onNavigate={onNavigate} />);
    await fireEvent.press(view.getByTestId("vita-open-train-btn"));
    expect(onNavigate).toHaveBeenCalledWith("/train");
    await fireEvent.press(view.getByTestId("vita-open-battles-btn"));
    expect(onNavigate).toHaveBeenCalledWith("/battles");
    expect(view.getByText("15:00")).toBeTruthy();
    expect(view.getByText(/Average sleep: 7.4 h/)).toBeTruthy();
  });
});
