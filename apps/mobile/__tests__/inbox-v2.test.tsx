import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import InboxScreen from "@/app/(tabs)/inbox";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { type InboxConversation, type InboxMessage, vitalClient } from "@/src/lib/api";
import {
  formatAppealDecision,
  formatBattleVerificationTier,
  formatCrewSprintDivision,
  formatMessageRequestStatus,
  formatModerationStatus,
  formatReportPriorityTier,
} from "@/src/lib/copy";
import enLocale from "@/src/locales/en.json";
import hiLocale from "@/src/locales/hi.json";
import taLocale from "@/src/locales/ta.json";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const ReactRef = jest.requireActual<typeof import("react")>("react");
    ReactRef.useEffect(() => {
      cb();
    }, [cb]);
  },
}));

jest.mock("@/src/context/AuthContext", () => ({
  useAuth: () => ({ displayName: "Aarav Patel", userId: "u-1", token: "tok-ws-1" }),
}));

class MockWebSocket {
  static OPEN = 1;
  static instances: MockWebSocket[] = [];
  readyState = MockWebSocket.OPEN;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  sent: string[] = [];

  constructor(public readonly url: string) {
    MockWebSocket.instances.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
  }
}

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

const CONVERSATIONS: InboxConversation[] = [
  {
    id: "conv-coach",
    title: "Coach Meera",
    is_group: false,
    status: "accepted",
    participant_status: "accepted",
    is_muted: false,
    has_coach_badge: true,
    last_message: "Check this mobility card",
    last_message_type: "shared_post",
    updated_at: "2026-12-27T10:00:00Z",
  },
  {
    id: "conv-req",
    title: "Stranger Athlete",
    is_group: false,
    status: "pending",
    participant_status: "pending",
    is_muted: false,
    has_coach_badge: false,
    last_message: "Hey check bit.ly/promo",
    last_message_type: "text",
    warning: "suspicious_link",
    updated_at: "2026-12-27T09:00:00Z",
  },
];

const THREAD_MESSAGES: InboxMessage[] = [
  {
    id: "msg-1",
    sender_user_id: "u-2",
    sender_name: "Coach Meera",
    sender_is_coach: true,
    message_type: "shared_post",
    content: "Check this external guide https://example.xyz/plan",
    attachment: { post_id: "p-1", author_name: "Coach Meera", post_type: "flex" },
    link_warning: true,
    suspicious_links: [{ url: "https://example.xyz/plan", domain: "example.xyz", reason: "suspicious_domain" }],
    reactions: [{ user_id: "u-2", reaction: "cheer" }],
    created_at: "2026-12-27T10:00:00Z",
  },
];

function renderInbox() {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <ToastProvider>
            <InboxScreen />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Stage C2-A Inbox v2 & Phase 6 Copy", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    MockWebSocket.instances = [];
    (globalThis as unknown as { WebSocket: typeof MockWebSocket }).WebSocket = MockWebSocket;
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders Primary vs Requests tabs, Coach badge, Accept/Decline/Block actions, and Mute toggle", async () => {
    jest.spyOn(vitalClient, "getChatConfig").mockResolvedValue({
      provider: "inhouse_ws",
      ws_path: "/ws/chat",
      stream_sdk_enabled: false,
      stream_api_key: null,
      stream_user_token: null,
    });
    jest.spyOn(vitalClient, "getConversations").mockResolvedValue({ items: CONVERSATIONS });
    const muteSpy = jest.spyOn(vitalClient, "muteConversation").mockResolvedValue({
      conversation_id: "conv-coach",
      is_muted: true,
      participant_status: "accepted",
    });
    const respondSpy = jest.spyOn(vitalClient, "respondConversationRequest").mockResolvedValue({
      conversation_id: "conv-req",
      participant_status: "accepted",
      is_muted: false,
    });

    const view = await renderInbox();
    await waitFor(() => expect(view.getByTestId("coach-badge-conv-coach")).toBeTruthy());
    expect(view.queryByTestId("accept-req-conv-req")).toBeNull();

    await fireEvent.press(view.getByTestId("mute-conv-conv-coach"));
    await waitFor(() => expect(muteSpy).toHaveBeenCalledWith("conv-coach", true));

    await fireEvent.press(view.getByText("Requests (1)"));
    await waitFor(() => expect(view.getByTestId("accept-req-conv-req")).toBeTruthy());
    await fireEvent.press(view.getByTestId("decline-req-conv-req"));
    await waitFor(() => expect(respondSpy).toHaveBeenCalledWith("conv-req", "decline"));
    await fireEvent.press(view.getByTestId("block-req-conv-req"));
    await waitFor(() => expect(respondSpy).toHaveBeenCalledWith("conv-req", "block"));
    await fireEvent.press(view.getByTestId("accept-req-conv-req"));
    await waitFor(() => expect(respondSpy).toHaveBeenCalledWith("conv-req", "accept"));
    view.unmount();
  });

  it("opens thread with link_warning banner, shared_post card, reaction toggle, and /ws/chat live frames", async () => {
    jest.spyOn(vitalClient, "getChatConfig").mockResolvedValue({
      provider: "inhouse_ws",
      ws_path: "/ws/chat",
      stream_sdk_enabled: false,
      stream_api_key: null,
      stream_user_token: null,
    });
    jest.spyOn(vitalClient, "getConversations").mockResolvedValue({ items: CONVERSATIONS });
    jest.spyOn(vitalClient, "getMessages").mockResolvedValue({ items: THREAD_MESSAGES });
    const reactSpy = jest.spyOn(vitalClient, "reactInboxMessage").mockResolvedValue({
      message_id: "msg-1",
      conversation_id: "conv-coach",
      user_id: "u-1",
      reaction: "fire",
    });

    const view = await renderInbox();
    await waitFor(() => expect(view.getByTestId("conv-open-conv-coach")).toBeTruthy());
    await fireEvent.press(view.getByTestId("conv-open-conv-coach"));

    await waitFor(() => expect(view.getByTestId("link-warning-msg-1")).toBeTruthy());
    expect(view.getByTestId("shared-card-msg-1")).toBeTruthy();

    await fireEvent.press(view.getByTestId("react-msg-msg-1-fire"));
    await waitFor(() => expect(reactSpy).toHaveBeenCalledWith("msg-1", "fire"));

    await waitFor(() => expect(MockWebSocket.instances.length).toBe(1));
    const ws = MockWebSocket.instances[0];
    expect(ws.url).toContain("/ws/chat?token=tok-ws-1");

    await act(async () => {
      ws.onopen?.();
      ws.onmessage?.({
        data: JSON.stringify({
          type: "chat.typing",
          conversation_id: "conv-coach",
          user_id: "u-2",
          is_typing: true,
        }),
      });
    });
    await waitFor(() => expect(view.getByTestId("inbox-typing-indicator")).toBeTruthy());

    await act(async () => {
      ws.onmessage?.({
        data: JSON.stringify({
          type: "chat.message",
          conversation_id: "conv-coach",
          message: {
            id: "msg-live-2",
            sender_user_id: "u-2",
            sender_name: "Coach Meera",
            message_type: "text",
            content: "Live /ws/chat hello!",
            created_at: "2026-12-27T10:02:00Z",
          },
        }),
      });
    });
    await waitFor(() => expect(view.getByText("Live /ws/chat hello!")).toBeTruthy());
    view.unmount();
  });

  it("formats Phase 6 enums cleanly and aligns pulse/inbox locales across en, hi, and ta", () => {
    expect(formatReportPriorityTier("critical_child_safety")).toBe("Critical Safety (1h SLA)");
    expect(formatModerationStatus("in_review")).toBe("In Review");
    expect(formatAppealDecision("overturned")).toBe("Restored (Overturned)");
    expect(formatCrewSprintDivision("Gold")).toBe("Gold Division");
    expect(formatBattleVerificationTier("camera_verified")).toBe("Camera Verified");
    expect(formatMessageRequestStatus("pending")).toBe("Message Request");

    for (const sec of ["pulse", "inbox"] as const) {
      expect(Object.keys(hiLocale[sec]).sort()).toEqual(Object.keys(enLocale[sec]).sort());
      expect(Object.keys(taLocale[sec]).sort()).toEqual(Object.keys(enLocale[sec]).sort());
    }
  });
});
