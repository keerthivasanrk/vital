import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import YouProfileScreen from "@/app/(tabs)/you";
import AccountCentreScreen from "@/app/account-centre";
import CoachHubScreen from "@/app/coach-hub";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { VitalApiError, vitalClient } from "@/src/lib/api";
import {
  formatCoachAssistFocus, formatCredentialType, formatInvoiceStatus,
  formatPayoutStatus, formatProgramPlanKind,
} from "@/src/lib/copy";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";
import {
  SAMPLE_CLIENT_CONSENTED, SAMPLE_CLIENT_SUMMARY, SAMPLE_CLIENT_UNGRANTED,
  SAMPLE_COACH_EARNINGS, SAMPLE_COACH_PRIVATE_PENDING, SAMPLE_COACH_PRIVATE_VERIFIED,
  SAMPLE_CREATED_BLUEPRINT_OFFER, SAMPLE_CRED_PENDING, SAMPLE_MESSAGE_META,
  SAMPLE_PROGRAM_PUSH, SAMPLE_VITA_DRAFT,
} from "./fixtures/phase8HubFixtures";
import { SAMPLE_SUB_PLUS_ACTIVE } from "./fixtures/phase8PlanFixtures";
import { SAMPLE_SHOWCASE, SAMPLE_SOCIAL_PROFILE } from "./fixtures/socialC2BFixtures";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => { cb(); }, [cb]);
  },
}));
jest.mock("@/src/context/AuthContext", () => {
  const actual = jest.requireActual<typeof import("@/src/context/AuthContext")>("@/src/context/AuthContext");
  return {
    ...actual,
    useAuth: () => ({
      userId: "u-1", token: "tok-1", me: { display_name: "Meera Rao", username: "meera" },
      refreshMe: jest.fn().mockResolvedValue(undefined), signOut: jest.fn().mockResolvedValue(undefined),
    }),
  };
});

const SAFE_METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } };
function renderWithProviders(ui: React.ReactElement) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <BottomSheetModalProvider>
            <ToastProvider>{ui}</ToastProvider>
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Phase 8 Stage C2-B Verified Coach Hub, Consent, AI Labeling & Navigation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
  });
  afterEach(() => jest.restoreAllMocks());

  it("submits Coach KYC with masked PAN, clears raw PAN, uploads pending credential, and publishes offer", async () => {
    jest.spyOn(vitalClient, "getMyCoachApplication")
      .mockRejectedValueOnce(new VitalApiError({ status: 404, title: "Not Found", detail: "No coach profile" }))
      .mockResolvedValue(SAMPLE_COACH_PRIVATE_VERIFIED);
    const applySpy = jest.spyOn(vitalClient, "applyAsCoach").mockResolvedValue(SAMPLE_COACH_PRIVATE_PENDING);
    const credSpy = jest.spyOn(vitalClient, "uploadCoachCredential").mockResolvedValue({ ...SAMPLE_CRED_PENDING, id: "cred-pend-2", title: "NASM Nutrition Coach" });
    const offerSpy = jest.spyOn(vitalClient, "createCoachOffer").mockResolvedValue(SAMPLE_CREATED_BLUEPRINT_OFFER);
    jest.spyOn(vitalClient, "listCoachHubClients").mockResolvedValue({ coach_id: "coach-me-1", clients: [] });
    jest.spyOn(vitalClient, "getCoachEarnings").mockResolvedValue(SAMPLE_COACH_EARNINGS);

    const view = await renderWithProviders(<CoachHubScreen />);
    await waitFor(() => expect(view.getByTestId("kyc-display-name-input")).toBeTruthy());

    await fireEvent.changeText(view.getByTestId("kyc-display-name-input"), "Meera Rao");
    await fireEvent.changeText(view.getByTestId("kyc-legal-name-input"), "Meera Rao Fitness LLP");
    await fireEvent.changeText(view.getByTestId("kyc-city-input"), "Bengaluru");
    await fireEvent.changeText(view.getByTestId("kyc-pan-input"), "ABCDE1234F");
    await fireEvent.press(view.getByTestId("kyc-submit-btn"));

    await waitFor(() => expect(applySpy).toHaveBeenCalledWith(
      expect.objectContaining({ display_name: "Meera Rao", legal_name: "Meera Rao Fitness LLP", pan_number: "ABCDE1234F" })
    ));
    expect(view.getByTestId("coach-kyc-pan-masked").props.children).toContain("XXXXXX1234");
    expect(view.getByTestId("kyc-pan-input").props.value).toBe("");
    expect(view.queryByText("ABCDE1234F")).toBeNull();
    expect(view.getByTestId("coach-kyc-status-badge").props.accessibilityLabel).toBe("Pending Review");
    expect(view.getByTestId("coach-credential-item-cred-pend-1")).toBeTruthy();

    await fireEvent.changeText(view.getByTestId("cred-title-input"), "NASM Nutrition Coach");
    await fireEvent.changeText(view.getByTestId("cred-issuer-input"), "NASM");
    await fireEvent.press(view.getByTestId("cred-upload-btn"));
    await waitFor(() => expect(credSpy).toHaveBeenCalledWith(
      expect.objectContaining({ credential_type: "cpt", title: "NASM Nutrition Coach" })
    ));
    expect(view.getByTestId("coach-credential-item-cred-pend-2")).toBeTruthy();
    await view.unmount();

    const verifiedView = await renderWithProviders(<CoachHubScreen />);
    await waitFor(() => expect(verifiedView.getByTestId("coach-hub-tab-kyc")).toBeTruthy());
    await fireEvent.press(verifiedView.getByTestId("coach-hub-tab-kyc"));
    await waitFor(() => expect(verifiedView.getByTestId("coach-hub-open-publisher-btn")).toBeTruthy());
    expect(verifiedView.getByTestId("coach-kyc-status-badge").props.accessibilityLabel).toBe("Verified Coach");
    expect(verifiedView.getByTestId("coach-credential-item-cred-ver-1")).toBeTruthy();

    await fireEvent.press(verifiedView.getByTestId("coach-hub-open-publisher-btn"));
    await waitFor(() => expect(verifiedView.getByTestId("offer-pub-title-input")).toBeTruthy());
    for (const t of ["coach_pass", "crew", "blueprint", "sprint", "session"]) {
      expect(verifiedView.getByTestId(`offer-pub-type-${t}`)).toBeTruthy();
    }
    await fireEvent.press(verifiedView.getByTestId("offer-pub-type-blueprint"));
    await fireEvent.press(verifiedView.getByTestId("offer-pub-period-program"));
    await fireEvent.press(verifiedView.getByTestId("offer-pub-rail-razorpay_subscriptions"));
    await fireEvent.changeText(verifiedView.getByTestId("offer-pub-title-input"), "6-Week Bodyweight Blueprint");
    await fireEvent.changeText(verifiedView.getByTestId("offer-pub-price-input"), "2499");
    await fireEvent.press(verifiedView.getByTestId("offer-pub-submit-btn"));

    await waitFor(() => expect(offerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "6-Week Bodyweight Blueprint", offer_type: "blueprint", billing_rail: "razorpay_subscriptions",
        prices: [expect.objectContaining({ billing_period: "program", amount_paise: 249900 })],
      })
    ));
  });

  it("enforces Coach Pass consent gate, explicit VITA Assist AI badge, program push, and India tax earnings", async () => {
    jest.spyOn(vitalClient, "getMyCoachApplication").mockResolvedValue(SAMPLE_COACH_PRIVATE_VERIFIED);
    jest.spyOn(vitalClient, "listCoachHubClients").mockResolvedValue({
      coach_id: "coach-me-1", clients: [SAMPLE_CLIENT_UNGRANTED, SAMPLE_CLIENT_CONSENTED],
    });
    jest.spyOn(vitalClient, "getCoachEarnings").mockResolvedValue(SAMPLE_COACH_EARNINGS);
    const summarySpy = jest.spyOn(vitalClient, "getCoachClientSummary").mockResolvedValue(SAMPLE_CLIENT_SUMMARY);
    const draftSpy = jest.spyOn(vitalClient, "generateVitaCoachAssistDraft").mockResolvedValue(SAMPLE_VITA_DRAFT);
    const metaSpy = jest.spyOn(vitalClient, "recordCoachMessageMeta").mockResolvedValue(SAMPLE_MESSAGE_META);
    const pushSpy = jest.spyOn(vitalClient, "pushCoachProgram").mockResolvedValue(SAMPLE_PROGRAM_PUSH);

    const view = await renderWithProviders(<CoachHubScreen />);
    await waitFor(() => expect(view.getByTestId("coach-hub-client-enr-ungranted")).toBeTruthy());

    await fireEvent.press(view.getByTestId("coach-hub-client-enr-ungranted"));
    await waitFor(() => expect(view.getByTestId("coach-client-awaiting-consent")).toBeTruthy());
    expect(summarySpy).not.toHaveBeenCalled();
    expect(view.queryByTestId("vita-assist-panel")).toBeNull();
    await fireEvent.press(view.getByLabelText("Close dialog"));

    await fireEvent.press(view.getByTestId("coach-hub-client-enr-consented"));
    await waitFor(() => expect(view.getByTestId("coach-client-consented-summary")).toBeTruthy());
    expect(summarySpy).toHaveBeenCalledWith("enr-consented");
    expect(view.getByTestId("coach-client-no-numbers-badge")).toBeTruthy();
    expect(view.getByText(/Body metrics hidden per client Coach Pass/i)).toBeTruthy();

    await fireEvent.press(view.getByTestId("vita-assist-generate-btn"));
    await waitFor(() => expect(draftSpy).toHaveBeenCalledWith("enr-consented", { focus_area: "overall", coach_prompt: null }));
    expect(view.getByTestId("vita-assist-ai-badge")).toBeTruthy();
    expect(view.getByText("VITA Coach Assist (AI-Drafted — Coach Review Required)")).toBeTruthy();

    await fireEvent.changeText(view.getByTestId("vita-assist-draft-input"), "Great consistency across 3 workouts this week!");
    await fireEvent.press(view.getByTestId("vita-assist-record-meta-btn"));
    await waitFor(() => expect(metaSpy).toHaveBeenCalledWith("enr-consented", expect.objectContaining({
      message_kind: "vita_assist_draft", is_ai_assisted: true, coach_edited: true,
    })));
    await waitFor(() => expect(view.getByTestId("vita-assist-meta-saved")).toBeTruthy());

    await fireEvent.press(view.getByTestId("vita-assist-copy-to-program-btn"));
    await fireEvent.changeText(view.getByTestId("program-push-title-input"), "Week 2 Gentle Mobility");
    await fireEvent.press(view.getByTestId("program-push-submit-btn"));
    await waitFor(() => expect(pushSpy).toHaveBeenCalledWith("enr-consented", expect.objectContaining({
      title: "Week 2 Gentle Mobility", plan_kind: "workout", is_ai_assisted: true,
    })));
    await waitFor(() => expect(view.getByTestId("program-push-success-banner")).toBeTruthy());
    expect(view.getByText("COACH_PROGRAM_PUSHED · Week 2 Gentle Mobility")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Close dialog"));

    await fireEvent.press(view.getByTestId("coach-hub-tab-earnings"));
    await waitFor(() => expect(view.getByTestId("coach-earnings-card")).toBeTruthy());
    const taxItems = [
      "Platform fee 15%", "GST 18% on fee", "GST TCS Sec 52 0.50%", "TDS Sec 194-O (0.10%/5.00%)",
      "Pending CA & Legal Counsel verification", "₹10,000.00", "-₹1,500.00", "-₹270.00", /T\+7 settlement schedule/i, "Scheduled (T+7)",
    ];
    for (const txt of taxItems) expect(view.getByText(txt)).toBeTruthy();
    expect(view.getAllByText("₹8,170.00")).toHaveLength(2);
  });

  it("links /plans, /coaches, and /coach-hub calmly from You tab and Account Centre", async () => {
    jest.spyOn(vitalClient, "getSocialProfile").mockResolvedValue(SAMPLE_SOCIAL_PROFILE);
    jest.spyOn(vitalClient, "getUserShowcase").mockResolvedValue(SAMPLE_SHOWCASE);
    jest.spyOn(vitalClient, "getFollowRequests").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "getMutedUsers").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "getChasers").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "getSuggestedChasers").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "getSubscription").mockResolvedValue(SAMPLE_SUB_PLUS_ACTIVE);

    const youView = await renderWithProviders(<YouProfileScreen />);
    await waitFor(() => expect(youView.getByTestId("you-current-plan-badge")).toBeTruthy());
    expect(youView.getByText("Plus")).toBeTruthy();
    await fireEvent.press(youView.getByTestId("you-open-plans-btn"));
    await fireEvent.press(youView.getByTestId("you-open-coaches-btn"));
    await fireEvent.press(youView.getByTestId("you-open-coach-hub-btn"));
    expect(mockPush).toHaveBeenCalledWith("/plans");
    expect(mockPush).toHaveBeenCalledWith("/coaches");
    expect(mockPush).toHaveBeenCalledWith("/coach-hub");
    await youView.unmount();

    jest.spyOn(vitalClient, "getAccountCentre").mockResolvedValue({
      account: { user_id: "u-1", email: "a@b.com", phone: null, username: "meera", display_name: "Meera" },
      settings: { default_post_visibility: "friends", allow_friend_requests: true, show_on_leaderboards: false, units_system: "metric", is_private_account: false, allow_messages_from: "chasers", theme_preference: "dark", two_factor_enabled: false, reduced_motion: false },
      security: { active_sessions_count: 1, sessions: [] },
      consents: [],
    });
    jest.spyOn(vitalClient, "getScientificReferences").mockResolvedValue({ references: [] });
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([]);

    const acView = await renderWithProviders(<AccountCentreScreen />);
    await waitFor(() => expect(acView.getByTestId("account-plans-row")).toBeTruthy());
    await fireEvent.press(acView.getByTestId("account-plans-row"));
    await fireEvent.press(acView.getByTestId("account-coaches-row"));
    await fireEvent.press(acView.getByTestId("account-coach-hub-row"));
    expect(mockPush).toHaveBeenCalledWith("/plans");
    expect(mockPush).toHaveBeenCalledWith("/coaches");
    expect(mockPush).toHaveBeenCalledWith("/coach-hub");

    expect(Object.keys(hiLocale.coachHub).sort()).toEqual(Object.keys(enLocale.coachHub).sort());
    expect(Object.keys(taLocale.coachHub).sort()).toEqual(Object.keys(enLocale.coachHub).sort());
    expect([
      formatPayoutStatus("pending"), formatInvoiceStatus("issued"),
      formatProgramPlanKind("meal"), formatCredentialType("dietitian"), formatCoachAssistFocus("recovery"),
    ]).toEqual(["Scheduled (T+7)", "Issued", "Nutrition", "Registered Dietitian", "Recovery"]);
  });
});
