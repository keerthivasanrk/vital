import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import PulseScreen from "@/app/(tabs)/pulse";
import { ToastProvider } from "@/src/components/ui/Toast";
import { ThemeProvider } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { PULSE_V2_SAMPLE_POSTS, PULSE_V2_SAMPLE_STORIES } from "./fixtures/pulseV2Fixtures";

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
  useAuth: () => ({ displayName: "Aarav Patel", userId: "u-1", token: "tok-1" }),
}));

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function renderPulse() {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider>
          <ToastProvider>
            <PulseScreen />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

describe("Stage C2-A Pulse v2 Screen", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("auto-seeds empty feed, renders sample/macros-hidden/blur-preview/Data-Saver clip cards, toggles reactions and Saved tab", async () => {
    const getFeedSpy = jest
      .spyOn(vitalClient, "getFeed")
      .mockResolvedValueOnce({ items: [], tab: "for_you" })
      .mockResolvedValue({ items: PULSE_V2_SAMPLE_POSTS, tab: "for_you" });
    const seedSpy = jest
      .spyOn(vitalClient, "seedColdStart")
      .mockResolvedValue({ seeded: true, official_username: "vital_team", sample_posts_count: 3 });
    jest.spyOn(vitalClient, "getStories").mockResolvedValue(PULSE_V2_SAMPLE_STORIES);
    const reactSpy = jest.spyOn(vitalClient, "reactToPost").mockResolvedValue({ ok: true });
    const unreactSpy = jest
      .spyOn(vitalClient, "deletePostReaction")
      .mockResolvedValue({ post_id: "p-blur", removed: true });
    const deleteSpy = jest
      .spyOn(vitalClient, "deletePost")
      .mockResolvedValue({ deleted: true, post_id: "p-blur" });

    const view = await renderPulse();
    await waitFor(() => expect(seedSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(view.getByTestId("sample-badge-p-sample")).toBeTruthy());

    expect(view.getByTestId("macros-hidden-p-sample")).toBeTruthy();
    expect(view.getByTestId("blur-veil-p-blur")).toBeTruthy();
    await fireEvent.press(view.getByTestId("unblur-btn-p-blur"));
    expect(view.getByTestId("post-image-p-blur")).toBeTruthy();
    expect(view.getByTestId("reblur-btn-p-blur")).toBeTruthy();

    expect(view.getByTestId("clip-datasaver-p-clip")).toBeTruthy();
    expect(view.getByText("Captions (VTT) Ready")).toBeTruthy();
    await fireEvent.press(view.getByTestId("load-clip-btn-p-clip"));
    expect(view.queryByTestId("clip-datasaver-p-clip")).toBeNull();

    await fireEvent.press(view.getByTestId("react-post-p-sample"));
    await waitFor(() => expect(reactSpy).toHaveBeenCalledWith("p-sample", "fire"));
    await fireEvent.press(view.getByTestId("react-post-p-blur"));
    await waitFor(() => expect(unreactSpy).toHaveBeenCalledWith("p-blur"));

    await fireEvent.press(view.getByTestId("delete-post-p-blur"));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith("p-blur"));

    await fireEvent.press(view.getByTestId("pulse-tab-saved"));
    await waitFor(() =>
      expect(getFeedSpy).toHaveBeenCalledWith("for_you", { savedOnly: true })
    );
  });

  it("opens Story Creator with stickers, records StoryView + viewers, and shares a post to Inbox", async () => {
    jest.spyOn(vitalClient, "getFeed").mockResolvedValue({ items: [PULSE_V2_SAMPLE_POSTS[0]], tab: "for_you" });
    jest.spyOn(vitalClient, "getStories").mockResolvedValue(PULSE_V2_SAMPLE_STORIES);
    const viewStorySpy = jest
      .spyOn(vitalClient, "viewStory")
      .mockResolvedValue({ story_id: "st-1", viewed: true, view_count: 4 });
    const viewersSpy = jest.spyOn(vitalClient, "getStoryViews").mockResolvedValue({
      items: [{ viewer_user_id: "u-2", display_name: "Coach Meera", viewed_at: "2026-12-27T10:05:00Z" }],
    });
    const createStorySpy = jest.spyOn(vitalClient, "createStory").mockResolvedValue(PULSE_V2_SAMPLE_STORIES[0]);
    jest.spyOn(vitalClient, "getConversations").mockResolvedValue({
      items: [
        {
          id: "conv-1",
          title: "Coach Meera",
          is_group: false,
          status: "accepted",
          participant_status: "accepted",
          last_message: "Keep moving!",
          last_message_type: "text",
          updated_at: "2026-12-27T10:00:00Z",
        },
      ],
    });
    const sendMsgSpy = jest.spyOn(vitalClient, "sendMessage").mockResolvedValue({ id: "msg-share-1" });

    const view = await renderPulse();
    await waitFor(() => expect(view.getByTestId("story-item-st-1")).toBeTruthy());

    await fireEvent.press(view.getByTestId("story-item-st-1"));
    await waitFor(() => expect(viewStorySpy).toHaveBeenCalledWith("st-1"));
    await waitFor(() => expect(viewersSpy).toHaveBeenCalledWith("st-1"));
    expect(view.getByTestId("story-view-count")).toBeTruthy();
    expect(view.getByText(/Coach Meera/)).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Close"));

    await fireEvent.press(view.getByTestId("add-story-btn"));
    await fireEvent.changeText(
      view.getByPlaceholderText("Showing up for 15 minutes today..."),
      "Evening Walk Done"
    );
    await fireEvent.press(view.getByTestId("story-sticker-PR"));
    await fireEvent.press(view.getByTestId("story-publish-btn"));
    await waitFor(() =>
      expect(createStorySpy).toHaveBeenCalledWith(
        "Evening Walk Done",
        "friends",
        expect.objectContaining({ stickers: ["Rhythm", "PR"] })
      )
    );

    await fireEvent.press(view.getByTestId("share-post-p-sample"));
    await waitFor(() => expect(view.getByTestId("share-send-conv-1")).toBeTruthy());
    await fireEvent.press(view.getByTestId("share-send-conv-1"));
    await waitFor(() =>
      expect(sendMsgSpy).toHaveBeenCalledWith(
        "conv-1",
        expect.objectContaining({ message_type: "shared_post" })
      )
    );
  });

  it("uploads snapshot media and enforces meal macros hidden + transformation blur defaults in composer", async () => {
    jest.spyOn(vitalClient, "getFeed").mockResolvedValue({ items: [PULSE_V2_SAMPLE_POSTS[0]], tab: "for_you" });
    jest.spyOn(vitalClient, "getStories").mockResolvedValue(PULSE_V2_SAMPLE_STORIES);
    const urlSpy = jest.spyOn(vitalClient, "createMediaUploadUrl").mockResolvedValue({
      provider: "local",
      upload_url: "/api/v1/social/media/upload",
      storage_bucket: "vital-social-public",
      storage_key: "posts/u-1/snap.jpg",
      upload_token: "tok-up",
      signed_url: "https://example.test/snap.jpg",
      content_type: "image/jpeg",
      media_type: "image",
      status: "ready",
    });
    const upSpy = jest.spyOn(vitalClient, "uploadSocialMedia").mockResolvedValue({
      storage_bucket: "vital-social-public",
      storage_key: "posts/u-1/snap.jpg",
      signed_url: "https://example.test/snap.jpg",
      bytes_written: 16,
      content_type: "image/jpeg",
    });
    const createSpy = jest.spyOn(vitalClient, "createPost").mockResolvedValue({
      id: "p-new-1",
      post_type: "transformation",
      caption: "Steady progress",
      visibility: "friends",
      macros_visible: false,
      blur_preview: true,
      is_sample: false,
      is_hidden: false,
      wellbeing_score: 1.0,
      media: [],
      created_at: "2026-12-27T11:00:00Z",
    });

    const view = await renderPulse();
    await waitFor(() => expect(view.getByTestId("pulse-create-post-btn")).toBeTruthy());
    await fireEvent.press(view.getByTestId("pulse-create-post-btn"));

    await fireEvent.press(view.getByTestId("composer-type-meal"));
    expect(view.getByTestId("composer-macros-toggle").props.value).toBe(false);

    await fireEvent.press(view.getByTestId("composer-type-transformation"));
    expect(view.getByTestId("composer-blur-toggle").props.value).toBe(true);

    await fireEvent.press(view.getByTestId("composer-attach-photo"));
    await waitFor(() => expect(urlSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(upSpy).toHaveBeenCalledTimes(1));

    await fireEvent.changeText(
      view.getByPlaceholderText("Share your workout, meal reflection, or calm win..."),
      "Steady progress"
    );
    await fireEvent.press(view.getByTestId("composer-publish-btn"));
    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          post_type: "transformation",
          blur_preview: true,
          media_keys: [expect.objectContaining({ storage_key: "posts/u-1/snap.jpg" })],
        })
      )
    );
  });
});
