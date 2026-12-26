import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import * as Reanimated from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render } from "@testing-library/react-native";
import { TodayVitaStrip } from "@/src/components/today/TodayVitaStrip";
import { ChatBubble, VitalNavBar, VitaOrb, type VitaOrbState } from "@/src/components/ui";
import { ThemeProvider, useTheme } from "@/src/context/ThemeContext";
import { type CoachProactiveInsightItem, vitalClient } from "@/src/lib/api";
import {
  formatPreviewStatus,
  formatProviderMode,
  formatSafetyCategory,
  formatVitaLanguage,
  formatVitaTone,
} from "@/src/lib/copy";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function OrbHarness({ state }: { readonly state: VitaOrbState }) {
  const { setReducedMotionOverride } = useTheme();
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setReducedMotionOverride(true)}>
        <Text>Enable Reduced Motion</Text>
      </Pressable>
      <VitaOrb state={state} size={56} showLottie testID="vita-orb" />
    </>
  );
}

describe("VitaOrb, VitalNavBar, ChatBubble, TodayVitaStrip, and VITA v2 APIs", () => {
  afterEach(() => jest.restoreAllMocks());

  it("renders VitaOrb across all 4 states and honors reducedMotion=true", async () => {
    const cancelSpy = jest.spyOn(Reanimated, "cancelAnimation");
    const states: readonly VitaOrbState[] = ["idle", "listening", "thinking", "speaking"];
    const view = await render(<ThemeProvider><OrbHarness state="idle" /></ThemeProvider>);

    for (const state of states) {
      await view.rerender(<ThemeProvider><OrbHarness state={state} /></ThemeProvider>);
      const root = view.getByTestId("vita-orb");
      const ring = StyleSheet.flatten(view.getByTestId("vita-orb-ring").props.style);
      const lottie = view.getByTestId("vita-orb-lottie");
      expect(root.props.accessibilityValue).toEqual({ text: state });
      expect(root.props.accessibilityState).toEqual({ busy: state === "thinking" });
      expect(lottie.props.autoPlay).toBe(true);
      expect(lottie.props.loop).toBe(true);
      expect(lottie.props.progress).toBeUndefined();
      expect(ring.borderStyle).toBe(state === "thinking" ? "dashed" : "solid");
      expect(ring.borderWidth).toBe(state === "idle" ? 0 : state === "speaking" ? 2 : 2.5);
    }

    cancelSpy.mockClear();
    await fireEvent.press(view.getByText("Enable Reduced Motion"));
    const staticLottie = view.getByTestId("vita-orb-lottie");
    expect(cancelSpy).toHaveBeenCalled();
    expect(staticLottie.props.autoPlay).toBe(false);
    expect(staticLottie.props.loop).toBe(false);
    expect(staticLottie.props.progress).toBe(0.5);
  });

  it("renders VitaOrb inside VitalNavBar and richFooter inside ChatBubble", async () => {
    const routes = ["index", "inbox", "pulse", "you"].map((name) => ({ key: name, name }));
    const navView = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider><VitalNavBar state={{ index: 0, routes }} /></ThemeProvider>
      </SafeAreaProvider>
    );
    expect(navView.getByLabelText("Open VITA AI Coach")).toBeTruthy();
    expect(navView.getByTestId("nav-vita-orb")).toBeTruthy();
    expect(navView.getByTestId("nav-vita-orb-lottie")).toBeTruthy();

    const chatView = await render(
      <ThemeProvider>
        <ChatBubble role="assistant" message="Protein is on track." richFooter={<Text testID="rich-footer">Card</Text>} />
      </ThemeProvider>
    );
    expect(chatView.getByTestId("rich-footer")).toBeTruthy();
  });

  it("renders proactive insight in TodayVitaStrip and falls back to deterministic tip", async () => {
    const onMute = jest.fn();
    const insight: CoachProactiveInsightItem = {
      id: "ins-1", category: "nutrition", title: "Steady Protein Support",
      message: "About 25 g protein remains toward today's target.",
      day_block: "afternoon", local_date: "2026-12-26",
      suggested_action: { action_type: "open_fuel_next_meal", label: "See Meal Options" },
      source_ids: ["issn-protein-2017"],
    };
    const baseProps = {
      nutrition: null, hydration: null, workoutTitle: "Upper Body", workoutCompleted: false,
      isRestDay: false, remainingMissionsCount: 1, dismissed: false, onDismiss: jest.fn(), onAskVita: jest.fn(),
    };
    const view = await render(<ThemeProvider><TodayVitaStrip {...baseProps} proactiveInsight={insight} onMuteCategory={onMute} /></ThemeProvider>);
    expect(view.getByText("Steady Protein Support")).toBeTruthy();
    expect(view.getByText("Fuel")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Mute topic"));
    expect(onMute).toHaveBeenCalledWith("nutrition");

    await view.rerender(<ThemeProvider><TodayVitaStrip {...baseProps} proactiveInsight={null} /></ThemeProvider>);
    expect(view.getByText("Upper Body is scheduled today")).toBeTruthy();
  });

  it("streams SSE events, falls back when getReader is missing, and aligns VITA copy", async () => {
    const baseResp = {
      session_id: "s-1", reply: "Drink water steadily.", grounded_context: {}, pending_action: null,
      action_preview: null, rich_cards: [], citations: [], tool_traces: [{ tool: "compute_hydration", status: "ok" }],
      safety_escalation: null, ai_personalization_enabled: false, provider_mode: "deterministic", tone: "gentle", language: "en",
    };
    const sseText = `event: tool_status\ndata: ${JSON.stringify({ tool: "compute_hydration", status: "ok" })}\n\nevent: token\ndata: ${JSON.stringify({ text: "Drink " })}\n\nevent: done\ndata: ${JSON.stringify(baseResp)}\n\n`;
    const bytes = Uint8Array.from(Array.from(sseText, (c) => c.charCodeAt(0)));
    let readCount = 0;
    jest.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true, status: 200, headers: { get: () => null },
      body: { getReader: () => ({ read: async () => (readCount++ === 0 ? { done: false, value: bytes } : { done: true, value: undefined }), releaseLock: jest.fn() }) },
    } as unknown as Response).mockResolvedValueOnce({ ok: true, status: 200, headers: { get: () => null }, body: null } as unknown as Response);

    const onToken = jest.fn();
    const onDone = jest.fn();
    await vitalClient.streamCoachMessage("Hydration", { onToken, onDone });
    expect(onToken).toHaveBeenCalledWith("Drink ");
    expect(onDone).toHaveBeenCalledWith(baseResp);

    const askSpy = jest.spyOn(vitalClient, "askCoach").mockResolvedValue(baseResp);
    await vitalClient.streamCoachMessage("Water check", { onToken, onDone });
    expect(askSpy).toHaveBeenCalledWith("Water check", undefined);
    expect(formatVitaTone("coach")).toBe("Coach");
    expect(formatVitaLanguage("ta")).toBe("Tamil");
    expect(formatSafetyCategory("self_harm_crisis")).toBe("Crisis Support");
    expect(formatPreviewStatus("committed")).toBe("Applied");
    expect(formatProviderMode("deterministic")).toBe("Grounded Local");
    expect(Object.keys(hiLocale.vita).sort()).toEqual(Object.keys(enLocale.vita).sort());
    expect(Object.keys(taLocale.vita).sort()).toEqual(Object.keys(enLocale.vita).sort());
  });
});
