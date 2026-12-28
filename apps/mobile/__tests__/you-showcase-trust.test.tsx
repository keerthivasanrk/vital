import React from "react";
import { Share } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import YouProfileScreen from "@/app/(tabs)/you";
import AccountCentreScreen from "@/app/account-centre";
import ModerationStatusScreen from "@/app/moderation-status";
import SocialProfileScreen from "@/app/social-profile";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { generateQrMatrix } from "@/src/lib/qrMatrix";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";
import {
  SAMPLE_MOD_STATUS,
  SAMPLE_SHOWCASE,
  SAMPLE_SOCIAL_PROFILE,
} from "./fixtures/socialC2BFixtures";

const mockPush = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ userId: "u-2" }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => {
      cb();
    }, [cb]);
  },
}));

jest.mock("@/src/context/AuthContext", () => {
  const actual = jest.requireActual<typeof import("@/src/context/AuthContext")>("@/src/context/AuthContext");
  return {
    ...actual,
    useAuth: () => ({
      userId: "u-1",
      token: "tok-1",
      me: { display_name: "Aarav Patel", username: "aarav" },
      refreshMe: jest.fn().mockResolvedValue(undefined),
      signOut: jest.fn().mockResolvedValue(undefined),
    }),
  };
});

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

describe("Stage C2-B You Showcase/QR/Mutes, Account Privacy & Moderation Trust", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(SecureStore, "getItemAsync").mockResolvedValue(null);
    jest.spyOn(SecureStore, "setItemAsync").mockResolvedValue();
  });
  afterEach(() => jest.restoreAllMocks());

  it("generates deterministic QR matrices and wires Showcase, SVG QR Invite, and Requests/Mutes on You", async () => {
    const m1 = generateQrMatrix("vital://social/u/aarav");
    const m2 = generateQrMatrix("vital://social/u/aarav");
    const m3 = generateQrMatrix("vital://social/u/meera");
    expect(m1.length).toBe(21);
    expect(m1).toEqual(m2);
    expect(m1).not.toEqual(m3);
    expect(m1[0][0]).toBe(true);
    expect(m1[0][20]).toBe(true);
    expect(m1[20][0]).toBe(true);

    jest.spyOn(vitalClient, "getSocialProfile").mockResolvedValue(SAMPLE_SOCIAL_PROFILE);
    jest.spyOn(vitalClient, "getUserShowcase").mockResolvedValue(SAMPLE_SHOWCASE);
    jest.spyOn(vitalClient, "getFollowRequests").mockResolvedValue({
      items: [{ id: "req-1", follower_user_id: "u-3", display_name: "Riya", username: "riya", status: "pending", created_at: "2026-12-27T08:00:00Z" }],
    });
    jest.spyOn(vitalClient, "getMutedUsers").mockResolvedValue({
      items: [{ user_id: "u-4", display_name: "Kiran", username: "kiran", muted_at: "2026-12-26T08:00:00Z" }],
    });
    jest.spyOn(vitalClient, "getChasers").mockResolvedValue({
      items: [{ user_id: "u-5", display_name: "Dev", username: "dev", level: 4, is_chasing: false }],
    });
    jest.spyOn(vitalClient, "getSuggestedChasers").mockResolvedValue({
      items: [{ user_id: "u-6", display_name: "Neha", username: "neha", bio: null, level: 5, rank_title: "Builder", mutual_chasers_count: 2, shared_goal: "strength", is_coach: false }],
    });
    const inviteSpy = jest.spyOn(vitalClient, "createSocialInvite").mockResolvedValue({
      id: "si-1",
      code: "VIT-QR77",
      invite_type: "chaser",
      target_id: null,
      deep_link: "vital://invite/VIT-QR77",
      max_uses: 5,
      uses_count: 0,
      expires_at: "2027-01-03T08:00:00Z",
    });
    const shareSpy = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: "sharedAction", activityType: undefined });
    const respondReqSpy = jest.spyOn(vitalClient, "respondFollowRequest").mockResolvedValue({ id: "req-1", follower_user_id: "u-3", status: "accepted" });
    const unmuteSpy = jest.spyOn(vitalClient, "unmuteUser").mockResolvedValue({ muted_user_id: "u-4", muted: false });
    const removeSpy = jest.spyOn(vitalClient, "removeChaser").mockResolvedValue({ removed_user_id: "u-5", removed: true });
    const followSpy = jest.spyOn(vitalClient, "followUser").mockResolvedValue({ target_user_id: "u-6", chasing: false, status: "pending" });

    const view = await renderWithProviders(<YouProfileScreen />);
    await waitFor(() => expect(view.getByTestId("showcase-privacy-notice")).toBeTruthy());
    expect(view.getByTestId("showcase-coach-badge")).toBeTruthy();
    expect(view.getByText("Pull-Up")).toBeTruthy();

    await fireEvent.press(view.getByTestId("you-qr-share-btn"));
    await waitFor(() => expect(view.getByTestId("profile-qr-svg")).toBeTruthy());
    expect(view.getByTestId("profile-deep-link").props.children).toBe("vital://social/u/aarav");
    await fireEvent.press(view.getByTestId("create-invite-link-btn"));
    await waitFor(() => expect(inviteSpy).toHaveBeenCalled());
    expect(view.getByTestId("invite-code-box")).toBeTruthy();
    await fireEvent.press(view.getByTestId("share-profile-btn"));
    await waitFor(() => expect(shareSpy).toHaveBeenCalled());
    await fireEvent.press(view.getByLabelText("Close"));

    await fireEvent.press(view.getByTestId("you-manage-requests-btn"));
    await waitFor(() => expect(view.getByTestId("accept-follow-req-req-1")).toBeTruthy());
    await fireEvent.press(view.getByTestId("accept-follow-req-req-1"));
    await waitFor(() => expect(respondReqSpy).toHaveBeenCalledWith("req-1", "accept"));
    await fireEvent.press(view.getByTestId("unmute-user-u-4"));
    await waitFor(() => expect(unmuteSpy).toHaveBeenCalledWith("u-4"));
    await fireEvent.press(view.getByTestId("remove-chaser-u-5"));
    await waitFor(() => expect(removeSpy).toHaveBeenCalledWith("u-5"));
    await fireEvent.press(view.getByTestId("chase-suggested-u-6"));
    await waitFor(() => expect(followSpy).toHaveBeenCalledWith("u-6"));
  });

  it("shows Pending on private SocialProfileScreen follow and supports Mute/Unmute", async () => {
    jest.spyOn(vitalClient, "getSocialProfile").mockResolvedValue({
      ...SAMPLE_SOCIAL_PROFILE,
      user_id: "u-2",
      is_private_account: true,
      is_chasing: false,
    });
    jest.spyOn(vitalClient, "getUserShowcase").mockResolvedValue({ ...SAMPLE_SHOWCASE, user_id: "u-2" });
    jest.spyOn(vitalClient, "getMutedUsers").mockResolvedValue({ items: [] });
    jest.spyOn(vitalClient, "followUser").mockResolvedValue({ target_user_id: "u-2", chasing: false, status: "pending" });
    const muteSpy = jest.spyOn(vitalClient, "muteUser").mockResolvedValue({ muted_user_id: "u-2", muted: true });
    const unmuteSpy = jest.spyOn(vitalClient, "unmuteUser").mockResolvedValue({ muted_user_id: "u-2", muted: false });

    const view = await renderWithProviders(<SocialProfileScreen />);
    await waitFor(() => expect(view.getByTestId("social-profile-follow-btn")).toBeTruthy());

    await fireEvent.press(view.getByTestId("social-profile-follow-btn"));
    await waitFor(() => expect(view.getByText("Pending")).toBeTruthy());

    await fireEvent.press(view.getByTestId("social-profile-mute-btn"));
    await waitFor(() => expect(muteSpy).toHaveBeenCalledWith("u-2"));
    await fireEvent.press(view.getByTestId("social-profile-mute-btn"));
    await waitFor(() => expect(unmuteSpy).toHaveBeenCalledWith("u-2"));
  });

  it("updates Account Centre social privacy controls and submits appeals on ModerationStatusScreen", async () => {
    jest.spyOn(vitalClient, "getAccountCentre").mockResolvedValue({
      account: { user_id: "u-1", email: "a@b.com", phone: null, username: "aarav", display_name: "Aarav" },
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
      },
      security: { active_sessions_count: 1, sessions: [] },
      consents: [],
    });
    jest.spyOn(vitalClient, "getSubscription").mockResolvedValue({ plan_code: "free", price_inr: 0, status: "active" });
    jest.spyOn(vitalClient, "getScientificReferences").mockResolvedValue({ references: [] });
    jest.spyOn(vitalClient, "getConsents").mockResolvedValue([]);
    const updateSpy = jest.spyOn(vitalClient, "updateSettings").mockResolvedValue({});

    const acView = await renderWithProviders(<AccountCentreScreen />);
    await waitFor(() => expect(acView.getByTestId("post-visibility-public")).toBeTruthy());
    await fireEvent.press(acView.getByTestId("post-visibility-public"));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith({ default_post_visibility: "public" }));
    await fireEvent.press(acView.getByTestId("allow-messages-friends"));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith({ allow_messages_from: "friends" }));
    await fireEvent.press(acView.getByText("Trust, Appeals & Grievance Officer"));
    expect(mockPush).toHaveBeenCalledWith("/moderation-status");

    jest.spyOn(vitalClient, "getGrievanceOfficer").mockResolvedValue(SAMPLE_MOD_STATUS.grievance_officer);
    jest.spyOn(vitalClient, "getMyModerationStatus").mockResolvedValue(SAMPLE_MOD_STATUS);
    const appealSpy = jest.spyOn(vitalClient, "submitModerationAppeal").mockResolvedValue({
      id: "app-2",
      report_id: null,
      target_type: "post",
      target_id: "p-hidden-1",
      status: "pending",
      sla_due_at: "2027-01-12T10:00:00Z",
      created_at: "2026-12-28T10:00:00Z",
    });

    const modView = await renderWithProviders(<ModerationStatusScreen />);
    await waitFor(() => expect(modView.getByTestId("grievance-officer-card")).toBeTruthy());
    expect(modView.getByText("grievance@vital.in")).toBeTruthy();
    expect(modView.getByText("In Review")).toBeTruthy();
    expect(modView.getByText("Urgent Review (24h SLA)")).toBeTruthy();
    expect(modView.getByText("Under Appeal Review")).toBeTruthy();

    await fireEvent.press(modView.getByTestId("prefill-appeal-post-p-hidden-1"));
    await fireEvent.changeText(modView.getByTestId("appeal-reason-input"), "This was a mobility progress card.");
    await fireEvent.press(modView.getByTestId("submit-appeal-btn"));
    await waitFor(() =>
      expect(appealSpy).toHaveBeenCalledWith({
        report_id: null,
        target_type: "post",
        target_id: "p-hidden-1",
        reason: "This was a mobility progress card.",
      })
    );

    for (const sec of ["you", "battles", "crews", "moderation", "accountPrivacy"] as const) {
      expect(Object.keys(hiLocale[sec]).sort()).toEqual(Object.keys(enLocale[sec]).sort());
      expect(Object.keys(taLocale[sec]).sort()).toEqual(Object.keys(enLocale[sec]).sort());
    }
  });
});
