import { type Dispatch, type SetStateAction, useState } from "react";
import type { PostCommentItem } from "@/src/components/pulse/PulseSheets";
import { useOptionalToast } from "@/src/components/ui/Toast";
import {
  type FeedPost,
  type InboxConversation,
  type ReportTargetType,
  type StoryItemV2,
  type StoryViewerItem,
  vitalClient,
} from "@/src/lib/api";
import type { PostVisibility } from "@/src/lib/copy";
import { triggerHaptic } from "@/src/lib/haptics";

interface PulseMediaActionsDeps {
  readonly currentUserId: string | null;
  readonly loadPulse: () => Promise<void>;
  readonly setPosts: Dispatch<SetStateAction<FeedPost[]>>;
  readonly setComments: Dispatch<SetStateAction<PostCommentItem[]>>;
  readonly setSeenStories: Dispatch<SetStateAction<Record<string, boolean>>>;
  readonly setErrorMsg: Dispatch<SetStateAction<string | null>>;
  readonly setSheetError: Dispatch<SetStateAction<string | null>>;
}

export function usePulseMediaActions(deps: PulseMediaActionsDeps) {
  const toast = useOptionalToast();
  const [showStoryCreator, setShowStoryCreator] = useState(false);
  const [creatingStory, setCreatingStory] = useState(false);
  const [activeStory, setActiveStory] = useState<StoryItemV2 | null>(null);
  const [storyViewCount, setStoryViewCount] = useState(0);
  const [storyViewers, setStoryViewers] = useState<StoryViewerItem[]>([]);
  const [sharePost, setSharePost] = useState<FeedPost | null>(null);
  const [shareConversations, setShareConversations] = useState<InboxConversation[]>([]);
  const [sharingConvId, setSharingConvId] = useState<string | null>(null);

  async function toggleReaction(post: FeedPost): Promise<void> {
    try {
      triggerHaptic("light");
      if (post.user_reaction) {
        await vitalClient.deletePostReaction(post.id);
      } else {
        await vitalClient.reactToPost(post.id, "fire");
      }
      await deps.loadPulse();
    } catch (err) {
      deps.setErrorMsg(err instanceof Error ? err.message : "Could not update reaction.");
    }
  }

  async function deleteOwnPost(postId: string): Promise<void> {
    try {
      await vitalClient.deletePost(postId);
      deps.setPosts((prev) => prev.filter((p) => p.id !== postId));
      triggerHaptic("light");
      toast?.showToast({ tone: "info", message: "Post deleted." });
    } catch (err) {
      deps.setErrorMsg(err instanceof Error ? err.message : "Could not delete post.");
    }
  }

  async function deleteOwnComment(postId: string, commentId: string): Promise<void> {
    deps.setSheetError(null);
    try {
      await vitalClient.deletePostComment(postId, commentId);
      deps.setComments((prev) => prev.filter((c) => c.id !== commentId));
      await deps.loadPulse();
    } catch (err) {
      deps.setSheetError(err instanceof Error ? err.message : "Could not delete comment.");
    }
  }

  async function reportContentItem(
    targetType: ReportTargetType,
    targetId: string,
    reason = "Reported from Pulse feed"
  ): Promise<void> {
    try {
      await vitalClient.reportContent(targetType, targetId, reason);
      triggerHaptic("light");
      toast?.showToast({
        tone: "info",
        message: "Report submitted to VITAL moderation.",
      });
    } catch (err) {
      deps.setErrorMsg(err instanceof Error ? err.message : "Could not submit report.");
    }
  }

  async function toggleSavePost(postId: string): Promise<void> {
    try {
      await vitalClient.toggleSavePost(postId);
      await deps.loadPulse();
    } catch (err) {
      deps.setErrorMsg(err instanceof Error ? err.message : "Could not save post.");
    }
  }

  async function publishStory(payload: {
    readonly title: string;
    readonly visibility: PostVisibility;
    readonly stickers: readonly string[];
    readonly mediaKey?: string | null;
  }): Promise<void> {
    if (!payload.title.trim() || creatingStory) return;
    setCreatingStory(true);
    deps.setSheetError(null);
    try {
      await vitalClient.createStory(payload.title.trim(), payload.visibility, {
        stickers: payload.stickers,
        mediaKey: payload.mediaKey ?? undefined,
        cardPayload: { stickers: payload.stickers },
      });
      setShowStoryCreator(false);
      await deps.loadPulse();
      toast?.showToast({ tone: "success", message: "Story posted for 24 hours." });
    } catch (err) {
      deps.setSheetError(err instanceof Error ? err.message : "Could not publish story.");
    } finally {
      setCreatingStory(false);
    }
  }

  async function openStory(story: StoryItemV2): Promise<void> {
    deps.setSeenStories((prev) => ({ ...prev, [story.id]: true }));
    setActiveStory(story);
    setStoryViewCount(story.view_count ?? 0);
    setStoryViewers([]);
    try {
      const viewRes = await vitalClient.viewStory(story.id);
      setStoryViewCount(viewRes.view_count);
      if (deps.currentUserId && story.user_id === deps.currentUserId) {
        const viewersRes = await vitalClient.getStoryViews(story.id);
        setStoryViewers(viewersRes.items);
      }
    } catch {
      // Keep story open even if view-telemetry call fails
    }
  }

  async function openShareToInbox(post: FeedPost): Promise<void> {
    setSharePost(post);
    deps.setSheetError(null);
    try {
      const res = await vitalClient.getConversations();
      setShareConversations(res.items.filter((c) => (c.participant_status ?? c.status) !== "declined"));
    } catch (err) {
      setShareConversations([]);
      deps.setSheetError(err instanceof Error ? err.message : "Could not load Inbox threads.");
    }
  }

  async function sendPostToConversation(convId: string): Promise<void> {
    if (!sharePost || sharingConvId) return;
    setSharingConvId(convId);
    deps.setSheetError(null);
    try {
      await vitalClient.sendMessage(convId, {
        message_type: "shared_post",
        content: sharePost.caption,
        attachment: {
          post_id: sharePost.id,
          author_name: sharePost.author_name,
          post_type: sharePost.post_type,
          caption: sharePost.caption,
        },
      });
      setSharePost(null);
      toast?.showToast({ tone: "success", message: "Shared post to Inbox." });
    } catch (err) {
      deps.setSheetError(err instanceof Error ? err.message : "Could not share post.");
    } finally {
      setSharingConvId(null);
    }
  }

  return {
    showStoryCreator,
    setShowStoryCreator,
    creatingStory,
    activeStory,
    setActiveStory,
    storyViewCount,
    storyViewers,
    sharePost,
    setSharePost,
    shareConversations,
    sharingConvId,
    toggleReaction,
    deleteOwnPost,
    deleteOwnComment,
    reportContentItem,
    toggleSavePost,
    publishStory,
    openStory,
    openShareToInbox,
    sendPostToConversation,
  };
}
