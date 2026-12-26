import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import VitaScreen from "@/app/vita/index";
import VitaMemoryManagerScreen from "@/app/vita/memory";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { type CoachStreamHandlers, vitalClient } from "@/src/lib/api";
import {
  SAMPLE_HISTORY,
  SAMPLE_MEAL_SOURCE_RESPONSE,
  SAMPLE_MEMORIES,
  SAMPLE_PREVIEW,
  SAMPLE_VOICE_RESPONSE,
} from "./fixtures/vitaV2Fixtures";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => {
      cb();
    }, [cb]);
  },
}));

jest.mock("@/src/context/AuthContext", () => ({
  useAuth: () => ({ displayName: "Aarav Patel", userId: "u-1", token: "tok" }),
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function renderWithShell(node: React.ReactElement) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <ToastProvider>{node}</ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Stage C2 VITA v2 Chat & Memory Manager", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("loads history/consents, toggles AI opt-in, changes tone, streams Orb states, renders RichCards, commits & undoes preview, and submits voice", async () => {
    jest.spyOn(vitalClient, "getCoachHistory").mockResolvedValue(SAMPLE_HISTORY);
    jest.spyOn(vitalClient, "getCoachMemories").mockResolvedValue({ items: [...SAMPLE_MEMORIES] });
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([
      { consent_type: "ai_personalization", policy_version: "1.0", granted: false },
    ]);
    jest.spyOn(vitalClient, "getFeatureFlags").mockResolvedValue({
      flags: { vita_voice: true },
      items: [{ key: "vita_voice", enabled: true, description: "Voice turn" }],
    });
    const consentSpy = jest.spyOn(vitalClient, "updateConsents").mockResolvedValue({
      consent_type: "ai_personalization",
      policy_version: "1.0",
      granted: true,
    });
    let curTone = "gentle";
    let curLang = "en";
    const prefsSpy = jest.spyOn(vitalClient, "updateCoachPreferences").mockImplementation(async (patch) => {
      if (patch.vita_tone) curTone = patch.vita_tone;
      if (patch.vita_language) curLang = patch.vita_language;
      return {
        vita_tone: curTone,
        vita_language: curLang,
        muted_insight_categories: [],
        updated_at: "2026-12-26T06:35:00Z",
      };
    });

    let streamHandlers: CoachStreamHandlers = {};
    let resolveStream!: (val: typeof SAMPLE_MEAL_SOURCE_RESPONSE) => void;
    jest.spyOn(vitalClient, "streamCoachMessage").mockImplementation((_msg, handlers) => {
      streamHandlers = handlers;
      return new Promise((resolve) => {
        resolveStream = resolve;
      });
    });

    const commitSpy = jest.spyOn(vitalClient, "commitCoachPreview").mockResolvedValue({
      committed: true,
      preview: { ...SAMPLE_PREVIEW, status: "committed", requires_confirmation: false, can_undo: true },
      result: { calorie_target_kcal: 1850 },
      can_undo: true,
    });
    const undoSpy = jest.spyOn(vitalClient, "undoCoachPreview").mockResolvedValue({
      undone: true,
      preview: { ...SAMPLE_PREVIEW, status: "undone", requires_confirmation: false, can_undo: false },
      restored: { calorie_target_kcal: 2000 },
    });
    const voiceSpy = jest
      .spyOn(vitalClient, "sendCoachVoiceTurn")
      .mockResolvedValue(SAMPLE_VOICE_RESPONSE);

    const view = await renderWithShell(<VitaScreen />);
    await waitFor(() =>
      expect(view.getByText("Welcome back! Ready to inspect your Fuel and Flow plan.")).toBeTruthy()
    );
    expect(view.getByTestId("vita-ai-consent-card")).toBeTruthy();

    // Mic is strictly inside bottom dock beside Send
    const dock = view.getByTestId("vita-input-dock");
    expect(within(dock).getByTestId("vita-mic-btn")).toBeTruthy();
    expect(within(dock).getByTestId("vita-send-btn")).toBeTruthy();

    await fireEvent.press(view.getByTestId("vita-enable-ai-consent-btn"));
    await waitFor(() => expect(consentSpy).toHaveBeenCalledWith("ai_personalization", true));
    await fireEvent.press(view.getByTestId("vita-tone-hype"));
    await waitFor(() => expect(prefsSpy).toHaveBeenCalledWith({ vita_tone: "hype" }));
    await fireEvent.press(view.getByTestId("vita-lang-ta"));
    await waitFor(() => expect(prefsSpy).toHaveBeenCalledWith({ vita_language: "ta" }));

    await fireEvent.changeText(view.getByTestId("vita-chat-input"), "What should I eat next?");
    await fireEvent.press(view.getByTestId("vita-send-btn"));
    expect(view.getByTestId("vita-header-orb").props.accessibilityValue).toEqual({ text: "thinking" });

    await act(async () => {
      streamHandlers.onToolStatus?.({ tool: "get_today_summary", status: "ok" });
      streamHandlers.onToken?.("Here are high-protein ");
    });
    expect(view.getByTestId("vita-header-orb").props.accessibilityValue).toEqual({ text: "speaking" });

    await act(async () => {
      streamHandlers.onCards?.({
        rich_cards: SAMPLE_MEAL_SOURCE_RESPONSE.rich_cards,
        citations: SAMPLE_MEAL_SOURCE_RESPONSE.citations,
        action_preview: SAMPLE_PREVIEW,
        pending_action: null,
        safety_escalation: null,
      });
      streamHandlers.onDone?.(SAMPLE_MEAL_SOURCE_RESPONSE);
      resolveStream(SAMPLE_MEAL_SOURCE_RESPONSE);
    });
    await waitFor(() =>
      expect(view.getByTestId("vita-header-orb").props.accessibilityValue).toEqual({ text: "idle" })
    );

    expect(view.getByText(/Paneer Bhurji \+ Rotis/)).toBeTruthy();
    expect(view.getByText(/Open Access/)).toBeTruthy();
    await fireEvent.press(view.getByTestId("vita-open-meal-builder-btn"));
    expect(mockPush).toHaveBeenCalledWith("/fuel");
    await fireEvent.press(view.getByTestId("vita-open-references-btn"));
    expect(mockPush).toHaveBeenCalledWith("/scientific-references");

    // Confirm ActionPreview -> Toast Undo -> Undo status pill
    await fireEvent.press(view.getByTestId("vita-preview-confirm-pv-1"));
    await waitFor(() => expect(commitSpy).toHaveBeenCalledWith("pv-1", "vita-commit-pv-1"));
    await waitFor(() => expect(view.getByText("Applied Adjust Fuel Calorie Target")).toBeTruthy());

    const undoButtons = view.getAllByLabelText("Undo");
    await fireEvent.press(undoButtons[undoButtons.length - 1]);
    await waitFor(() => expect(undoSpy).toHaveBeenCalledWith("pv-1"));
    await waitFor(() =>
      expect(view.getByTestId("vita-preview-status-pv-1").props.accessibilityLabel).toBe("Undone")
    );

    // Voice input bar beside Send
    await fireEvent.press(view.getByTestId("vita-mic-btn"));
    expect(view.getByTestId("vita-header-orb").props.accessibilityValue).toEqual({ text: "listening" });
    await fireEvent.changeText(view.getByTestId("vita-voice-transcript-input"), "Protein check");
    await fireEvent.press(view.getByTestId("vita-voice-submit-btn"));
    await waitFor(() => expect(voiceSpy).toHaveBeenCalledWith("Protein check", "ta", "hype"));
    await waitFor(() =>
      expect(view.getByText("Voice check complete: 48 g protein remaining today.")).toBeTruthy()
    );

    // Open Memory Manager
    await fireEvent.press(view.getByTestId("vita-memory-btn"));
    expect(mockPush).toHaveBeenCalledWith("/vita/memory");
  });

  it("disables mic cleanly when vita_voice=False and handles CRUD in /vita/memory", async () => {
    jest.spyOn(vitalClient, "getCoachHistory").mockResolvedValue({
      session: null,
      messages: [],
      sessions: [],
    });
    jest.spyOn(vitalClient, "getCoachMemories").mockResolvedValue({ items: [...SAMPLE_MEMORIES] });
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([]);
    jest.spyOn(vitalClient, "getFeatureFlags").mockResolvedValue({
      flags: { vita_voice: false },
      items: [],
    });

    const view = await renderWithShell(<VitaScreen />);
    await waitFor(() => expect(view.getByTestId("vita-voice-disabled-notice")).toBeTruthy());
    expect(view.getByTestId("vita-mic-btn").props.accessibilityState).toMatchObject({ disabled: true });

    const addSpy = jest.spyOn(vitalClient, "addCoachMemory").mockResolvedValue({
      id: "mem-2",
      memory_key: "equipment",
      memory_value: "Has pull-up bar",
    });
    const updateSpy = jest.spyOn(vitalClient, "updateCoachMemory").mockResolvedValue({
      id: "mem-1",
      memory_key: "diet_exclude",
      memory_value: "Exclude eggs and paneer",
    });
    const delSpy = jest.spyOn(vitalClient, "deleteCoachMemory").mockResolvedValue(undefined);

    const memView = await renderWithShell(<VitaMemoryManagerScreen />);
    await waitFor(() => expect(memView.getByText("Exclude eggs from meal plans")).toBeTruthy());
    expect(memView.getByText("VITA stores memories only after your approval")).toBeTruthy();

    await fireEvent.changeText(memView.getByTestId("vita-memory-key-input"), "equipment");
    await fireEvent.changeText(memView.getByTestId("vita-memory-value-input"), "Has pull-up bar");
    await fireEvent.press(memView.getByTestId("vita-memory-add-btn"));
    await waitFor(() => expect(addSpy).toHaveBeenCalledWith("equipment", "Has pull-up bar"));

    await fireEvent.press(memView.getByTestId("vita-memory-edit-mem-1"));
    await fireEvent.changeText(memView.getByTestId("vita-memory-edit-input"), "Exclude eggs and paneer");
    await fireEvent.press(memView.getByTestId("vita-memory-edit-save-btn"));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith("mem-1", "Exclude eggs and paneer"));

    await fireEvent.press(memView.getByTestId("vita-memory-delete-mem-2"));
    await waitFor(() => expect(delSpy).toHaveBeenCalledWith("mem-2"));
  });
});
