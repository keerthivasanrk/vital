import React from "react";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import AccountCentreScreen from "@/app/account-centre";
import ScientificReferencesScreen from "@/app/scientific-references";
import WelcomeScreen from "@/app/welcome";
import { OFFLINE_SAMPLE_DAY } from "@/src/components/auth/sampleDayFallback";
import { AuthProvider } from "@/src/context/AuthContext";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { type ScientificReferenceItem, vitalClient } from "@/src/lib/api";

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => true,
  }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => cb(), [cb]);
  },
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

const SAMPLE_REFS: readonly ScientificReferenceItem[] = [
  {
    id: "icmr-nin-dgi-2024",
    org: "ICMR-NIN",
    title: "ICMR-NIN Dietary Guidelines for Indians (2024)",
    source: "ICMR-NIN Dietary Guidelines for Indians",
    url: "https://www.nin.res.in/DGI2024.pdf",
    publication_year: 2024,
    version: "2024",
    licence: "Indian Public Health Guideline",
    intended_population: "Indian adult population",
    mapped_rule: "Dietary fibre >= 25 g/d and sodium < 2000 mg/d",
    evidence_limitation: "Population dietary guidance, not medical therapy.",
    last_verified_at: "2026-12-22",
    reviewer: "engineering-verified-awaiting-clinician",
    review_status: "pending_clinical_signoff",
    review_notes: "Pending external Indian dietitian sign-off.",
    is_active: true,
  },
  {
    id: "efsa-water-2010",
    org: "EFSA",
    title: "Scientific Opinion on Dietary Reference Values for Water",
    source: "EFSA Dietary Reference Values for Water (2010)",
    url: "https://efsa.onlinelibrary.wiley.com/doi/10.2903/j.efsa.2010.1459",
    publication_year: 2010,
    version: "2010",
    licence: "EFSA Open Scientific Opinion",
    intended_population: "Healthy adults",
    mapped_rule: "Weight-scaled hydration 35 mL/kg bounded 1600-4800 mL/d",
    evidence_limitation: "Renal fluid restrictions override general equations.",
    last_verified_at: "2026-12-22",
    reviewer: "clinical-board",
    review_status: "approved",
    review_notes: "Clinician verified.",
    is_active: true,
  },
];

function wrap(ui: React.ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <AuthProvider>
        <ThemeProvider>{ui}</ThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

describe("WelcomeScreen, SampleDayModal, ScientificReferencesScreen, and AccountCentre Phase 2", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
    jest.spyOn(SecureStore, "deleteItemAsync").mockResolvedValue();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("navigates across the 3 Welcome slides and fires Get started (18+)", async () => {
    const onContinue = jest.fn();
    const view = await render(wrap(<WelcomeScreen onContinueToAuth={onContinue} />));

    expect(view.getByText("Own Your Daily Rhythm")).toBeTruthy();
    expect(view.getByText("1 of 3")).toBeTruthy();

    await fireEvent.press(view.getByText("Next"));
    expect(view.getByText("Traceable Science, Zero Guilt")).toBeTruthy();

    await fireEvent.press(view.getByText("Next"));
    expect(view.getByText("Your Privacy, Unticked by Default")).toBeTruthy();

    await fireEvent.press(view.getByText("Back"));
    expect(view.getByText("Traceable Science, Zero Guilt")).toBeTruthy();

    await fireEvent.press(view.getByText("Get started (18+)"));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("opens SampleDayModal showing DemoBadge, 68% Momentum, Still open, and non-diagnostic notice", async () => {
    const sampleSpy = jest.spyOn(vitalClient, "getSampleDay").mockResolvedValue(OFFLINE_SAMPLE_DAY);
    const view = await render(wrap(<WelcomeScreen />));

    await fireEvent.press(view.getByTestId("welcome-sample-day-btn"));

    await waitFor(() => {
      expect(sampleSpy).toHaveBeenCalledTimes(1);
      expect(view.getByText("Sample Day · Demo Preview")).toBeTruthy();
    });
    expect(view.getByText("68%")).toBeTruthy();
    expect(view.getAllByText("Still open").length).toBeGreaterThanOrEqual(2);
    expect(view.getByText("+250 ml")).toBeTruthy();
    expect(view.getByText(OFFLINE_SAMPLE_DAY.non_diagnostic_notice)).toBeTruthy();

    await fireEvent.press(view.getByText("Get started (18+)"));
    expect(mockPush).toHaveBeenCalledWith("/auth");
  });

  it("renders ScientificReferencesScreen with Pending Clinical Review badge, search, filters, and source link", async () => {
    jest.spyOn(vitalClient, "getScientificReferences").mockResolvedValue({
      references: SAMPLE_REFS,
    });
    jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);
    const openSpy = jest.spyOn(Linking, "openURL").mockResolvedValue();

    const view = await render(wrap(<ScientificReferencesScreen />));

    await waitFor(() => {
      expect(view.getByText("ICMR-NIN Dietary Guidelines for Indians (2024)")).toBeTruthy();
    });
    expect(view.getByText("Pending Clinical Review")).toBeTruthy();
    expect(view.getByText("Clinician Reviewed")).toBeTruthy();
    expect(view.getByText("Scientific Opinion on Dietary Reference Values for Water")).toBeTruthy();

    await fireEvent.changeText(view.getByTestId("references-search-input"), "Water");
    expect(view.queryByText("ICMR-NIN Dietary Guidelines for Indians (2024)")).toBeNull();
    expect(view.getByText("Scientific Opinion on Dietary Reference Values for Water")).toBeTruthy();

    await fireEvent.press(view.getByLabelText("Open primary source"));
    await waitFor(() => {
      expect(openSpy).toHaveBeenCalledWith(SAMPLE_REFS[1].url);
    });
  });

  it("persists No-Numbers Mode & Hide Weight Trends and opens /scientific-references from Account Centre", async () => {
    jest.spyOn(vitalClient, "getAccountCentre").mockResolvedValue({
      account: { user_id: "u-1", email: "a@b.com", phone: null, username: "asha", display_name: "Asha" },
      settings: {
        default_post_visibility: "friends",
        allow_friend_requests: true,
        show_on_leaderboards: false,
        units_system: "metric",
        is_private_account: false,
        allow_messages_from: "chasers",
        theme_preference: "dark",
        two_factor_enabled: false,
        reduced_motion: false,
        no_numbers_mode: false,
        hide_weight_trends: false,
      },
      security: { active_sessions_count: 1, sessions: [] },
      consents: [],
    });
    jest.spyOn(vitalClient, "getSubscription").mockResolvedValue({
      plan_code: "free",
      price_inr: 0,
      status: "active",
    });
    jest.spyOn(vitalClient, "getScientificReferences").mockResolvedValue({ references: [] });
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([]);
    const updateSpy = jest.spyOn(vitalClient, "updateSettings").mockResolvedValue({});

    const view = await render(wrap(<AccountCentreScreen />));

    await waitFor(() => {
      expect(view.getByLabelText("No-Numbers Mode")).toBeTruthy();
    });

    await fireEvent(view.getByLabelText("No-Numbers Mode"), "valueChange", true);
    await fireEvent(view.getByLabelText("Hide Weight Trends"), "valueChange", true);
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({ no_numbers_mode: true });
      expect(updateSpy).toHaveBeenCalledWith({ hide_weight_trends: true });
    });

    await fireEvent.press(view.getByText("Scientific Reference Registry"));
    expect(mockPush).toHaveBeenCalledWith("/scientific-references");
  });
});
