import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import CoachDetailScreen from "@/app/coaches/[id]";
import CoachesDirectoryScreen from "@/app/coaches/index";
import PlansScreen from "@/app/plans";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import {
  formatBillingRail,
  formatCoachVerification,
  formatConsentScope,
  formatOfferType,
  formatSubscriptionStatus,
} from "@/src/lib/copy";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";
import {
  SAMPLE_CHECKOUT_CONFIRMED,
  SAMPLE_CHECKOUT_SANDBOX,
  SAMPLE_COACH_DETAIL,
  SAMPLE_COACH_SUMMARY,
  SAMPLE_CONSENT_GRANTED,
  SAMPLE_CONSENT_REVOKED,
  SAMPLE_ENROLLMENT_RESPONSE,
  SAMPLE_ENROLLMENT_UNTICKED,
  SAMPLE_ENTITLEMENTS_FREE,
  SAMPLE_OFFER_COACH_PASS,
  SAMPLE_PLANS_CATALOG,
  SAMPLE_RESTORE_RESULT,
  SAMPLE_SUB_FREE,
  SAMPLE_SUB_PLUS_ACTIVE,
  SAMPLE_SUB_PLUS_GRACE,
} from "./fixtures/phase8Fixtures";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: "coach-1" }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => { cb(); }, [cb]);
  },
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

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

describe("Phase 8 Stage C2-A Memberships & Ethical Coach Marketplace", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("renders Free core health guarantee, student discount, and sandbox checkout confirm on /plans", async () => {
    jest.spyOn(vitalClient, "getPlans").mockResolvedValue(SAMPLE_PLANS_CATALOG);
    jest.spyOn(vitalClient, "getEntitlements").mockResolvedValue(SAMPLE_ENTITLEMENTS_FREE);
    jest.spyOn(vitalClient, "getSubscription")
      .mockResolvedValueOnce(SAMPLE_SUB_FREE)
      .mockResolvedValue(SAMPLE_SUB_PLUS_ACTIVE);
    const checkoutSpy = jest.spyOn(vitalClient, "checkoutSubscription").mockResolvedValue(SAMPLE_CHECKOUT_SANDBOX);
    const confirmSpy = jest.spyOn(vitalClient, "confirmSubscriptionCheckout").mockResolvedValue(SAMPLE_CHECKOUT_CONFIRMED);

    const view = await renderWithProviders(<PlansScreen />);
    await waitFor(() => expect(view.getByTestId("plans-free-core-card")).toBeTruthy());
    expect(view.getByText(/Free always includes core health tracking/i)).toBeTruthy();
    expect(view.getByText("Save 30%")).toBeTruthy();
    expect(view.getByText("₹299")).toBeTruthy();
    expect(view.getByText("₹2,499")).toBeTruthy();

    await fireEvent(view.getByTestId("plans-student-toggle"), "valueChange", true);
    expect(view.getByText("₹209.30")).toBeTruthy();

    await fireEvent.press(view.getByText("Choose Plus Monthly"));
    await waitFor(() => expect(view.getByTestId("plan-checkout-initiate-btn")).toBeTruthy());
    await fireEvent.press(view.getByTestId("plan-checkout-initiate-btn"));
    await waitFor(() => expect(checkoutSpy).toHaveBeenCalledWith(
      { plan_code: "plus", discount_tier: "student", complete_sandbox_now: false },
      expect.any(String)
    ));

    await waitFor(() => expect(view.getByTestId("plan-checkout-confirm-btn")).toBeTruthy());
    await fireEvent.press(view.getByTestId("plan-checkout-confirm-btn"));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        order_id: "order_sbx_12345678",
        plan_code: "plus",
        confirm_token: "sbx_tok_001",
        provider: "sandbox",
        discount_tier: "student",
      }),
      expect.any(String)
    ));
  });

  it("displays 5-day grace period banner, 2-tap cancel, and restore purchases on /plans", async () => {
    jest.spyOn(vitalClient, "getPlans").mockResolvedValue(SAMPLE_PLANS_CATALOG);
    jest.spyOn(vitalClient, "getEntitlements").mockResolvedValue(SAMPLE_ENTITLEMENTS_FREE);
    jest.spyOn(vitalClient, "getSubscription").mockResolvedValue(SAMPLE_SUB_PLUS_GRACE);
    const cancelSpy = jest.spyOn(vitalClient, "cancelSubscription").mockResolvedValue({
      ...SAMPLE_SUB_PLUS_ACTIVE,
      step: "cancelled_at_period_end",
      cancel_at_period_end: true,
      current_period_end: "2027-01-29T00:00:00Z",
    });
    const restoreSpy = jest.spyOn(vitalClient, "restoreSubscription").mockResolvedValue(SAMPLE_RESTORE_RESULT);

    const view = await renderWithProviders(<PlansScreen />);
    await waitFor(() => expect(view.getByTestId("plans-grace-period-banner")).toBeTruthy());
    expect(view.getByText(/5-day grace period/i)).toBeTruthy();

    await fireEvent.press(view.getByTestId("plans-cancel-start-btn"));
    expect(cancelSpy).not.toHaveBeenCalled();
    expect(view.getByTestId("plans-cancel-confirm-panel")).toBeTruthy();

    await fireEvent.press(view.getByTestId("plans-cancel-confirm-btn"));
    await waitFor(() => expect(cancelSpy).toHaveBeenCalledWith({ confirm: true }));

    await fireEvent.press(view.getByTestId("plans-restore-btn"));
    await waitFor(() => expect(restoreSpy).toHaveBeenCalled());
    await waitFor(() => expect(view.getByTestId("plans-status-banner")).toBeTruthy());
  });

  it("supports empty seed fallback, multi-facet filtering, and navigation on /coaches", async () => {
    const listCoachesSpy = jest.spyOn(vitalClient, "listCoaches")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValue({ items: [SAMPLE_COACH_SUMMARY] });
    const listOffersSpy = jest.spyOn(vitalClient, "listOffers")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValue({ items: [SAMPLE_OFFER_COACH_PASS] });
    const seedSpy = jest.spyOn(vitalClient, "seedMarketplaceDemo").mockResolvedValue({
      seeded: true, is_demo: true, created_coaches: 2, created_offers: 6,
      verified_coaches_count: 2, active_offers_count: 6,
    });

    const view = await renderWithProviders(<CoachesDirectoryScreen />);
    await waitFor(() => expect(view.getByTestId("coaches-seed-btn")).toBeTruthy());
    await fireEvent.press(view.getByTestId("coaches-seed-btn"));
    await waitFor(() => expect(seedSpy).toHaveBeenCalled());
    await waitFor(() => expect(view.getByTestId("coaches-demo-banner")).toBeTruthy());

    await fireEvent.press(view.getByTestId("filter-specialty-calisthenics"));
    await fireEvent.press(view.getByTestId("filter-lang-hi"));
    await fireEvent.press(view.getByTestId("filter-offer-coach_pass"));
    await fireEvent.changeText(view.getByTestId("coaches-search-input"), "vital");

    await waitFor(() => expect(listOffersSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ query: "vital", category: "calisthenics", offerType: "coach_pass", language: "hi" })
    ));
    expect(listCoachesSpy).toHaveBeenCalled();

    await fireEvent.press(view.getByTestId("coach-card-coach-1"));
    expect(mockPush).toHaveBeenCalledWith("/coaches/coach-1");
  });

  it("renders Seller Disclosure, GST 18% checkout, unticked ConsentGrant save, and 1-tap revoke", async () => {
    jest.spyOn(vitalClient, "getCoachDetail").mockResolvedValue(SAMPLE_COACH_DETAIL);
    jest.spyOn(vitalClient, "listMyEnrollments")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [SAMPLE_ENROLLMENT_UNTICKED] })
      .mockResolvedValueOnce({ items: [{ ...SAMPLE_ENROLLMENT_UNTICKED, consent_grant: SAMPLE_CONSENT_GRANTED }] })
      .mockResolvedValue({ items: [{ ...SAMPLE_ENROLLMENT_UNTICKED, consent_grant: SAMPLE_CONSENT_REVOKED }] });
    const enrollSpy = jest.spyOn(vitalClient, "enrollInOffer").mockResolvedValue(SAMPLE_ENROLLMENT_RESPONSE);
    const consentSpy = jest.spyOn(vitalClient, "updateEnrollmentConsent").mockResolvedValue(SAMPLE_CONSENT_GRANTED);
    const revokeSpy = jest.spyOn(vitalClient, "revokeConsentGrant").mockResolvedValue(SAMPLE_CONSENT_REVOKED);

    const view = await renderWithProviders(<CoachDetailScreen />);
    await waitFor(() => expect(view.getByTestId("seller-disclosure-card")).toBeTruthy());
    expect(view.getByText("VITAL Wellness Collective Pvt Ltd")).toBeTruthy();
    expect(view.getByText(/XXXXXX0000/)).toBeTruthy();
    expect(view.getByText("PAN Verified")).toBeTruthy();
    expect(view.getByText(/grievance@vital\.app/)).toBeTruthy();

    await fireEvent.press(view.getByTestId("offer-enroll-btn-offer-1"));
    await waitFor(() => expect(view.getByTestId("offer-gst-breakdown")).toBeTruthy());
    expect(view.getByText("₹1,694.07")).toBeTruthy();
    expect(view.getByText("₹304.93")).toBeTruthy();

    await fireEvent.changeText(view.getByTestId("offer-intake-goal-input"), "Strength rhythm");
    await fireEvent.press(view.getByTestId("offer-checkout-submit-btn"));
    await waitFor(() => expect(enrollSpy).toHaveBeenCalledWith(
      expect.objectContaining({ offer_id: "offer-1", intake_answers: { primary_goal: "Strength rhythm" } }),
      expect.any(String)
    ));

    await waitFor(() => expect(view.getByTestId("post-enroll-manage-consent-btn")).toBeTruthy());
    await fireEvent.press(view.getByTestId("post-enroll-manage-consent-btn"));

    await waitFor(() => expect(view.getByTestId("consent-grant-sheet")).toBeTruthy());
    expect(view.getByTestId("consent-scope-meals").props.value).toBe(false);
    expect(view.getByTestId("consent-scope-workouts").props.value).toBe(false);
    expect(view.getByTestId("consent-scope-measurements").props.value).toBe(false);
    expect(view.getByTestId("consent-scope-checkins").props.value).toBe(false);
    expect(view.getByTestId("consent-include-body-metrics").props.value).toBe(false);

    await fireEvent(view.getByTestId("consent-scope-meals"), "valueChange", true);
    await fireEvent(view.getByTestId("consent-scope-workouts"), "valueChange", true);
    await fireEvent.press(view.getByTestId("consent-duration-90"));
    await fireEvent.press(view.getByTestId("consent-save-btn"));

    await waitFor(() => expect(consentSpy).toHaveBeenCalledWith("enr-1", {
      granted: true, scopes: ["meals", "workouts"], include_body_metrics: false, duration_days: 90,
    }));

    await waitFor(() => expect(view.getByTestId("manage-consent-btn-enr-1")).toBeTruthy());
    await fireEvent.press(view.getByTestId("manage-consent-btn-enr-1"));
    await waitFor(() => expect(view.getByTestId("consent-revoke-btn")).toBeTruthy());
    await fireEvent.press(view.getByTestId("consent-revoke-btn"));
    await waitFor(() => expect(revokeSpy).toHaveBeenCalledWith("cg-1"));
  });

  it("enforces Phase 8 locale key parity and enum copy formatters", () => {
    for (const sec of ["plans", "marketplace", "coachHub"] as const) {
      expect(Object.keys(hiLocale[sec]).sort()).toEqual(Object.keys(enLocale[sec]).sort());
      expect(Object.keys(taLocale[sec]).sort()).toEqual(Object.keys(enLocale[sec]).sort());
    }
    expect(formatOfferType("coach_pass")).toBe("1:1 Coach Pass");
    expect(formatBillingRail("google_play_ucb")).toBe("Google Play Billing (UCB)");
    expect(formatCoachVerification("verified")).toBe("Verified Coach");
    expect(formatConsentScope("checkins")).toBe("Sleep & Check-Ins");
    expect(formatSubscriptionStatus("grace_period")).toBe("Grace Period");
  });
});
