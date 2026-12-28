import React from "react";
import { Share } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import * as SkiaPkg from "@shopify/react-native-skia";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as Sharing from "expo-sharing";
import TodayScreen from "@/app/(tabs)/index";
import YouProfileScreen from "@/app/(tabs)/you";
import BattlesScreen from "@/app/battles";
import FlexCardStudioScreen from "@/app/flex-card";
import TrophiesScreen from "@/app/trophies";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import {
  formatLeagueDivision,
  formatNotificationSuppressReason,
  formatNotificationTone,
  formatRankTitle,
  formatTrophyCategory,
  formatTrophyRarity,
  formatTrophyTier,
} from "@/src/lib/copy";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";
import * as offlineQueue from "@/src/lib/offlineQueue";
import {
  SAMPLE_CREATED_FLEX_CARD,
  SAMPLE_DAILY_DROP_CLAIM,
  SAMPLE_DAILY_DROP_READY,
  SAMPLE_LEAGUES_OPTED_IN,
  SAMPLE_LEAGUES_PRIVATE,
  SAMPLE_PAUSED_RHYTHM,
  SAMPLE_REWARDS,
  SAMPLE_TODAY_HYDRATION,
  SAMPLE_TODAY_NUTRITION,
  SAMPLE_TROPHIES,
} from "./fixtures/phase7GamificationFixtures";
import { SAMPLE_BATTLES, SAMPLE_CREWS, SAMPLE_SHOWCASE, SAMPLE_SOCIAL_PROFILE } from "./fixtures/socialC2BFixtures";

const mockPush = jest.fn();

jest.mock("react-native-reanimated", () => {
  const base = jest.requireActual<Record<string, unknown>>("../jest.reanimated.mock");
  return {
    ...base,
    useEvent: (cb: (event: unknown) => void) => cb,
    useHandler: () => ({ doDependenciesDiffer: false, context: {} }),
    useComposedEventHandler:
      (handlers: readonly (((event: unknown) => void) | null)[]) => (event: unknown) => {
        for (const h of handlers) h?.(event);
      },
  };
});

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
  useAuth: () => ({
    displayName: "Aarav Patel",
    userId: "u-1",
    token: "tok-1",
    me: { id: "u-1", display_name: "Aarav Patel", username: "aarav", is_demo: false },
    refreshMe: jest.fn().mockResolvedValue(undefined),
  }),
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

describe("Phase 7 Stage C2-A Gamification, Flex Studio, Daily Drop, Rhythm & Leagues", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("renders Trophy Case filters, secret masking, progress bars, and equips cosmetic perks", async () => {
    jest.spyOn(vitalClient, "getTrophies").mockResolvedValue(SAMPLE_TROPHIES);
    jest.spyOn(vitalClient, "getRewards").mockResolvedValue(SAMPLE_REWARDS);
    const equipSpy = jest.spyOn(vitalClient, "equipReward").mockResolvedValue({
      equipped: true,
      code: "vita_violet_orb",
      title: "VITA Violet Halo Orb",
      slot: "orb_skin",
      is_competitive_advantage: false,
    });

    const view = await renderWithProviders(<TrophiesScreen />);
    await waitFor(() => expect(view.getByTestId("trophy-unlocked-summary")).toBeTruthy());
    expect(view.getByText("2 of 69 unlocked")).toBeTruthy();
    expect(view.getByText("Secret Trophy")).toBeTruthy();
    expect(view.getByText("6 / 15")).toBeTruthy();

    await fireEvent.press(view.getByTestId("trophy-cat-strength"));
    expect(view.getByText("Fifteen Foundations")).toBeTruthy();
    expect(view.queryByText("First Workout")).toBeNull();

    await fireEvent.press(view.getByTestId("open-cosmetics-drawer-btn"));
    await waitFor(() => expect(view.getByTestId("cosmetic-perks-drawer")).toBeTruthy());
    expect(view.getByText("Purely Cosmetic · Zero Paywalls")).toBeTruthy();
    await fireEvent.press(view.getByTestId("equip-perk-vita_violet_orb"));
    await waitFor(() => expect(equipSpy).toHaveBeenCalledWith("vita_violet_orb"));
  });

  it("defaults Hide Body Weight ON in Flex Studio, saves card, shares PNG snapshot and Share.share fallback", async () => {
    jest.spyOn(vitalClient, "getGamificationProfile").mockResolvedValue({
      total_xp: 600, level: 5, title: "Mover", streaks: [], achievements_unlocked: 2,
    });
    jest.spyOn(vitalClient, "getRhythm").mockResolvedValue(SAMPLE_PAUSED_RHYTHM);
    jest.spyOn(vitalClient, "getLeagues").mockResolvedValue(SAMPLE_LEAGUES_PRIVATE);
    jest.spyOn(vitalClient, "getFlexCards").mockResolvedValue({ items: [] });
    const createSpy = jest.spyOn(vitalClient, "createFlexCard").mockResolvedValue(SAMPLE_CREATED_FLEX_CARD);
    const shareSpy = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });

    const view = await renderWithProviders(<FlexCardStudioScreen />);
    await waitFor(() => expect(view.getByTestId("skia-flex-canvas")).toBeTruthy());
    expect(view.getByTestId("flex-card-svg-fallback")).toBeTruthy();
    expect(view.getByTestId("flex-hide-weight-toggle").props.value).toBe(true);

    await fireEvent.press(view.getByTestId("flex-kind-pr"));
    await fireEvent.press(view.getByTestId("flex-style-flex_aura_prism"));
    await fireEvent.press(view.getByTestId("flex-save-btn"));
    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({ card_kind: "pr", template_key: "flex_aura_prism", hide_body_weight: true })
      )
    );
    expect(view.getByText("Camera Verified")).toBeTruthy();

    await fireEvent.press(view.getByTestId("flex-share-btn"));
    await waitFor(() => expect(shareSpy).toHaveBeenCalled());

    const snapshotRef = {
      get current() {
        return { makeImageSnapshot: () => ({ encodeToBase64: () => "iVBORw0KGgo=" }) };
      },
      set current(_val: unknown) {},
    };
    jest.spyOn(SkiaPkg, "useCanvasRef").mockReturnValue(
      snapshotRef as unknown as ReturnType<typeof SkiaPkg.useCanvasRef>
    );
    const pngView = await renderWithProviders(<FlexCardStudioScreen />);
    await fireEvent.press(pngView.getByTestId("flex-share-btn"));
    await waitFor(() =>
      expect(Sharing.shareAsync).toHaveBeenCalledWith(
        expect.stringContaining("vital-flex-"),
        expect.objectContaining({ mimeType: "image/png" })
      )
    );
  });

  it("renders Rhythm paused comeback, Recovery Pass action, and Daily Drop claim on TodayScreen", async () => {
    jest.spyOn(vitalClient, "getDailySchedule").mockResolvedValue({
      items: [{ id: "m1", scheduled_time: "08:00", activity_type: "meal", title: "Breakfast", status: "done" }],
    });
    jest.spyOn(vitalClient, "getNutritionSummary").mockResolvedValue(SAMPLE_TODAY_NUTRITION);
    jest.spyOn(vitalClient, "getHydrationToday").mockResolvedValue(SAMPLE_TODAY_HYDRATION);
    jest.spyOn(vitalClient, "getGamificationProfile").mockResolvedValue({
      total_xp: 620,
      level: 5,
      title: "Builder",
      streaks: [{ category: "consistency", current_count: 6, recovery_grace_days_remaining: 2 }],
      achievements_unlocked: 2,
    });
    jest.spyOn(vitalClient, "getTodayWorkout").mockResolvedValue({ session: null });
    jest.spyOn(vitalClient, "getChallenges").mockResolvedValue([]);
    jest.spyOn(vitalClient, "getFeed").mockResolvedValue({ items: [], tab: "for_you" });
    jest.spyOn(vitalClient, "getNotifications").mockResolvedValue([]);
    jest.spyOn(offlineQueue, "listQueuedEvidence").mockResolvedValue([]);
    const appliedRhythm = {
      ...SAMPLE_PAUSED_RHYTHM,
      status: "rest_day",
      rhythm_label: "Planned Recovery Day",
      comeback_message: null,
      recovery_passes_remaining: 1,
      pass_applied_today: true,
    };
    jest.spyOn(vitalClient, "getRhythm")
      .mockResolvedValueOnce(SAMPLE_PAUSED_RHYTHM)
      .mockResolvedValue(appliedRhythm);
    jest.spyOn(vitalClient, "getDailyDrop")
      .mockResolvedValueOnce(SAMPLE_DAILY_DROP_READY)
      .mockResolvedValueOnce(SAMPLE_DAILY_DROP_READY)
      .mockResolvedValue({ ...SAMPLE_DAILY_DROP_READY, eligible: false, claimed_today: true });
    const passSpy = jest.spyOn(vitalClient, "useRecoveryPass").mockResolvedValue(appliedRhythm);
    const claimSpy = jest.spyOn(vitalClient, "claimDailyDrop").mockResolvedValue(SAMPLE_DAILY_DROP_CLAIM);

    const view = await renderWithProviders(<TodayScreen />);
    await waitFor(() => expect(view.getByTestId("rhythm-paused-banner")).toBeTruthy());
    expect(view.getByText("Recovery Passes: 2 left")).toBeTruthy();
    await fireEvent.press(view.getByTestId("use-recovery-pass-btn"));
    await waitFor(() => expect(passSpy).toHaveBeenCalled());
    await waitFor(() => expect(view.getByText("Recovery Passes: 1 left")).toBeTruthy());

    await fireEvent.press(view.getByTestId("daily-drop-claim-btn"));
    await waitFor(() => expect(claimSpy).toHaveBeenCalled());
    await waitFor(() => expect(view.getByTestId("daily-drop-earned-badge")).toBeTruthy());
  });

  it("renders Weekly Leagues privacy/standings, You quick launch, and Phase 7 locale/copy parity", async () => {
    jest.spyOn(vitalClient, "getChallenges").mockResolvedValue(SAMPLE_BATTLES);
    jest.spyOn(vitalClient, "getChallengeInvites").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "getLeaderboard").mockResolvedValue({ entries: [] });
    jest.spyOn(vitalClient, "getAchievements").mockResolvedValue([]);
    jest.spyOn(vitalClient, "getCrews").mockResolvedValue({ items: SAMPLE_CREWS });
    jest.spyOn(vitalClient, "getChasers").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "getLeagues")
      .mockResolvedValueOnce(SAMPLE_LEAGUES_PRIVATE)
      .mockResolvedValueOnce(SAMPLE_LEAGUES_OPTED_IN);

    const battlesView = await renderWithProviders(<BattlesScreen />);
    await waitFor(() => expect(battlesView.getByTestId("leagues-optin-notice")).toBeTruthy());
    await fireEvent.press(battlesView.getByTestId("leagues-manage-optin-btn"));
    expect(mockPush).toHaveBeenCalledWith("/account-centre");

    const optedView = await renderWithProviders(<BattlesScreen />);
    await waitFor(() => expect(optedView.getByTestId("league-my-standing")).toBeTruthy());
    expect(optedView.getByText("Rising")).toBeTruthy();

    jest.spyOn(vitalClient, "getSocialProfile").mockResolvedValue(SAMPLE_SOCIAL_PROFILE);
    jest.spyOn(vitalClient, "getUserShowcase").mockResolvedValue(SAMPLE_SHOWCASE);
    jest.spyOn(vitalClient, "getFollowRequests").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "getMutedUsers").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "getSuggestedChasers").mockResolvedValue({ items: [] });

    const youView = await renderWithProviders(<YouProfileScreen />);
    await waitFor(() => expect(youView.getByTestId("you-open-trophies-btn")).toBeTruthy());
    await fireEvent.press(youView.getByTestId("you-open-trophies-btn"));
    await fireEvent.press(youView.getByTestId("you-open-flex-btn"));
    await fireEvent.press(youView.getByTestId("you-open-widgets-btn"));
    expect(mockPush).toHaveBeenCalledWith("/trophies");
    expect(mockPush).toHaveBeenCalledWith("/flex-card");
    expect(mockPush).toHaveBeenCalledWith("/widgets-preview");

    for (const sec of ["trophies", "flexCard", "rhythm", "dailyDrop", "leagues", "notifications", "widgets"] as const) {
      expect(Object.keys(hiLocale[sec]).sort()).toEqual(Object.keys(enLocale[sec]).sort());
      expect(Object.keys(taLocale[sec]).sort()).toEqual(Object.keys(enLocale[sec]).sort());
    }
    expect(formatTrophyCategory("exploration")).toBe("Exploration");
    expect(formatTrophyTier("platinum")).toBe("Platinum");
    expect(formatTrophyRarity("legendary")).toBe("Legendary");
    expect(formatLeagueDivision("Peak")).toBe("Peak");
    expect(formatNotificationTone("gentle")).toBe("Gentle");
    expect(formatNotificationSuppressReason("quiet_hours_active")).toBe("Quiet hours active");
    expect(formatRankTitle("Legend")).toBe("Legend");
  });
});
