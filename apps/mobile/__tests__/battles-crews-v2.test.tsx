import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import BattlesScreen from "@/app/battles";
import CrewsScreen from "@/app/crews/index";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import {
  SAMPLE_BATTLE_INVITES,
  SAMPLE_BATTLES,
  SAMPLE_CREWS,
  SAMPLE_SPRINT,
  SAMPLE_STANDINGS,
} from "./fixtures/socialC2BFixtures";

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => {
      cb();
    }, [cb]);
  },
}));

jest.mock("@/src/context/AuthContext", () => ({
  useAuth: () => ({ displayName: "Aarav Patel", userId: "u-1", token: "tok-1" }),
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
          <ToastProvider>{ui}</ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Stage C2-B Battles v2 & Crew Sprints", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("renders ethical-only Battle Wizard categories, creates private-by-default battle, and joins by code", async () => {
    jest.spyOn(vitalClient, "getChallenges").mockResolvedValue(SAMPLE_BATTLES);
    jest.spyOn(vitalClient, "getChallengeInvites").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "getLeaderboard").mockResolvedValue({ entries: [] });
    jest.spyOn(vitalClient, "getAchievements").mockResolvedValue([]);
    jest.spyOn(vitalClient, "getCrews").mockResolvedValue({ items: SAMPLE_CREWS });
    jest.spyOn(vitalClient, "getChasers").mockResolvedValue({
      items: [{ user_id: "u-2", display_name: "Coach Meera", username: "meera", level: 9, is_chasing: true }],
    });
    const createSpy = jest.spyOn(vitalClient, "createChallenge").mockResolvedValue(SAMPLE_BATTLES[0]);
    const joinCodeSpy = jest.spyOn(vitalClient, "joinChallengeByCode").mockResolvedValue({
      challenge_id: "bat-9",
      joined: true,
      visibility: "private",
      title: "Invite Battle",
    });

    const view = await renderWithProviders(<BattlesScreen />);
    await waitFor(() => expect(view.getByTestId("open-battle-wizard-btn")).toBeTruthy());
    await fireEvent.press(view.getByTestId("open-battle-wizard-btn"));

    for (const cat of ["consistency", "steps", "hydration", "workouts", "calisthenics", "prs"]) {
      expect(view.getByTestId(`wizard-cat-${cat}`)).toBeTruthy();
    }
    expect(view.queryByText(/weight.?loss/i)).toBeNull();
    expect(view.queryByText(/calorie/i)).toBeNull();
    expect(view.queryByText(/fasting/i)).toBeNull();

    await fireEvent.changeText(view.getByTestId("wizard-battle-title-input"), "7-Day Steps Sync");
    await fireEvent.press(view.getByTestId("wizard-cat-steps"));
    await fireEvent.press(view.getByTestId("wizard-invitee-u-2"));
    await fireEvent.press(view.getByTestId("wizard-create-battle-btn"));

    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith(
        "7-Day Steps Sync",
        expect.objectContaining({
          category: "steps",
          visibility: "private",
          handicap_mode: "improvement",
          duration_days: 7,
          invitee_user_ids: ["u-2"],
        })
      )
    );

    await fireEvent.press(view.getByTestId("open-battle-wizard-btn"));
    await fireEvent.changeText(view.getByTestId("join-battle-code-input"), "bat-hyd99");
    await fireEvent.press(view.getByTestId("join-battle-code-btn"));
    await waitFor(() => expect(joinCodeSpy).toHaveBeenCalledWith("BAT-HYD99"));
  });

  it("handles Battle Invites, Leaderboard scope/Verified Only tiers, and Battle Standings finalization", async () => {
    jest.spyOn(vitalClient, "getChallenges").mockResolvedValue(SAMPLE_BATTLES);
    jest.spyOn(vitalClient, "getChallengeInvites").mockResolvedValue({ items: SAMPLE_BATTLE_INVITES });
    const lbSpy = jest.spyOn(vitalClient, "getLeaderboard").mockResolvedValue({
      entries: [
        { rank: 1, display_name: "Coach Meera", level: 9, score: 420, verification_tier: "pose_verified" },
        { rank: 2, display_name: "Aarav Patel", level: 6, score: 310, verification_tier: "sensor_verified" },
      ],
    });
    jest.spyOn(vitalClient, "getAchievements").mockResolvedValue([]);
    jest.spyOn(vitalClient, "getCrews").mockResolvedValue({ items: SAMPLE_CREWS });
    jest.spyOn(vitalClient, "getChasers").mockResolvedValue({ items: [] });
    const respondSpy = jest.spyOn(vitalClient, "respondChallengeInvite").mockResolvedValue({
      id: "inv-1",
      challenge_id: "bat-2",
      status: "accepted",
      joined: true,
    });
    const standingsSpy = jest.spyOn(vitalClient, "getBattleStandings").mockResolvedValue(SAMPLE_STANDINGS);
    const finalizeSpy = jest.spyOn(vitalClient, "finalizeBattle").mockResolvedValue({
      challenge_id: "bat-1",
      is_active: false,
      already_finalized: false,
      summary: "Great effort in 7-Day Hydration Rhythm! Every healthy session builds steady Rhythm.",
    });

    const view = await renderWithProviders(<BattlesScreen />);
    await waitFor(() => expect(view.getByTestId("battle-invites-card")).toBeTruthy());
    expect(view.getByText("Pose Verified")).toBeTruthy();
    expect(view.getByText("Sensor Verified")).toBeTruthy();

    await fireEvent.press(view.getByTestId("accept-battle-invite-inv-1"));
    await waitFor(() => expect(respondSpy).toHaveBeenCalledWith("inv-1", "accept"));

    await fireEvent.press(view.getByTestId("lb-scope-friends"));
    await waitFor(() =>
      expect(lbSpy).toHaveBeenCalledWith("consistency", { scope: "friends", verifiedOnly: false })
    );
    await fireEvent.press(view.getByTestId("lb-scope-city"));
    await waitFor(() =>
      expect(lbSpy).toHaveBeenCalledWith("consistency", { scope: "city", verifiedOnly: false })
    );
    await fireEvent(view.getByTestId("lb-verified-toggle"), "valueChange", true);
    await waitFor(() =>
      expect(lbSpy).toHaveBeenCalledWith("consistency", { scope: "city", verifiedOnly: true })
    );

    await fireEvent.press(view.getByTestId("open-standings-bat-1"));
    await waitFor(() => expect(standingsSpy).toHaveBeenCalledWith("bat-1"));
    expect(view.getByTestId("standing-tier-u-1")).toBeTruthy();
    expect(view.getByText("Camera Verified")).toBeTruthy();

    await fireEvent.press(view.getByTestId("finalize-battle-btn"));
    await waitFor(() => expect(finalizeSpy).toHaveBeenCalledWith("bat-1"));
    expect(view.getByTestId("battle-finalize-summary")).toBeTruthy();

    await fireEvent.press(view.getByTestId("open-crews-btn"));
    expect(mockPush).toHaveBeenCalledWith("/crews");
  });

  it("renders CrewsScreen Official badge, Crew Sprint divisions, Join/Leave, Invite Code, and Pulse link", async () => {
    jest
      .spyOn(vitalClient, "getCrews")
      .mockResolvedValueOnce({ items: SAMPLE_CREWS })
      .mockResolvedValue({ items: [{ ...SAMPLE_CREWS[0], joined: true, member_count: 149 }] });
    jest.spyOn(vitalClient, "getCrewSprint").mockResolvedValue(SAMPLE_SPRINT);
    const joinSpy = jest.spyOn(vitalClient, "joinCrew").mockResolvedValue({
      community_id: "crew-cal",
      name: "Calisthenics Founders",
      joined: true,
    });
    const leaveSpy = jest.spyOn(vitalClient, "leaveCrew").mockResolvedValue({
      community_id: "crew-cal",
      joined: false,
    });

    const view = await renderWithProviders(<CrewsScreen />);
    await waitFor(() => expect(view.getByTestId("crew-official-crew-cal")).toBeTruthy());
    expect(view.getByTestId("crew-sprint-card")).toBeTruthy();
    expect(view.getByText("Open Division")).toBeTruthy();
    expect(view.getByText("Bronze Division")).toBeTruthy();
    expect(view.getAllByText("Silver Division").length).toBeGreaterThanOrEqual(1);
    expect(view.getByText("Gold Division")).toBeTruthy();
    expect(view.getByText("68.5")).toBeTruthy();
    expect(view.getByText("14")).toBeTruthy();

    await fireEvent.press(view.getByTestId("crew-toggle-crew-cal"));
    await waitFor(() => expect(joinSpy).toHaveBeenCalledWith({ community_id: "crew-cal" }));
    await waitFor(() => expect(view.getByText("Leave")).toBeTruthy());

    await fireEvent.press(view.getByTestId("crew-toggle-crew-cal"));
    await waitFor(() => expect(leaveSpy).toHaveBeenCalledWith("crew-cal"));

    await fireEvent.changeText(view.getByTestId("crew-invite-code-input"), "cali-2026");
    await fireEvent.press(view.getByTestId("crew-join-code-btn"));
    await waitFor(() => expect(joinSpy).toHaveBeenCalledWith({ invite_code: "CALI-2026" }));

    await fireEvent.press(view.getByTestId("open-crew-pulse-btn"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/(tabs)/pulse",
      params: { communityId: "crew-cal" },
    });
  });
});
