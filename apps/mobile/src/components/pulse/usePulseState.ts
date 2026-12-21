import { useCallback, useState } from "react";
import type { DiscoverAthlete, PostCommentItem } from "@/src/components/pulse/PulseSheets";
import type { PulseStoryItem } from "@/src/components/pulse/PulseStoriesStrip";
import { type FeedPost, vitalClient } from "@/src/lib/api";
import type { PostVisibility } from "@/src/lib/copy";
import { triggerHaptic } from "@/src/lib/haptics";

export type PulseTabId = "for_you" | "following" | "clips";

export function usePulseState() {
  const [tab, setTab] = useState<PulseTabId>("for_you");
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [stories, setStories] = useState<PulseStoryItem[]>([]);
  const [seenStories, setSeenStories] = useState<Record<string, boolean>>({});
  const [mutedClips, setMutedClips] = useState(true);

  const [showComposer, setShowComposer] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [postType, setPostType] = useState<"flex" | "clip" | "milestone">("flex");
  const [caption, setCaption] = useState("");
  const [cardMetric, setCardMetric] = useState("Workout Completed · +50 XP");
  const [visibility, setVisibility] = useState<PostVisibility>("friends");

  const [showDiscover, setShowDiscover] = useState(false);
  const [discoverQ, setDiscoverQ] = useState("");
  const [athletes, setAthletes] = useState<DiscoverAthlete[]>([]);

  const [commentPost, setCommentPost] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<PostCommentItem[]>([]);
  const [newComment, setNewComment] = useState("");
  const [activeStory, setActiveStory] = useState<{ author_name: string; title: string } | null>(
    null
  );

  const loadPulse = useCallback(async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const [feedRes, storyRes] = await Promise.all([
        vitalClient.getFeed(tab),
        vitalClient.getStories(),
      ]);
      setPosts(feedRes.items);
      setStories(storyRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Pulse feed.");
    } finally {
      setRefreshing(false);
    }
  }, [tab]);

  async function publishPost(): Promise<void> {
    if (!caption.trim() || publishing) return;
    setPublishing(true);
    setSheetError(null);
    try {
      await vitalClient.createPost({
        post_type: postType,
        caption: caption.trim(),
        visibility,
        achievement_card:
          postType === "flex" || postType === "milestone"
            ? { title: "VITAL Flex", metric: cardMetric }
            : undefined,
        clip_metadata:
          postType === "clip"
            ? { duration_sec: 15, category: "training", title: caption.trim().slice(0, 48) }
            : undefined,
      });
      setCaption("");
      setShowComposer(false);
      await loadPulse();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setPublishing(false);
    }
  }

  async function openComments(post: FeedPost): Promise<void> {
    setSheetError(null);
    setCommentPost(post);
    try {
      const res = await vitalClient.getPostComments(post.id);
      setComments(res.items);
    } catch (err) {
      setComments([]);
      setSheetError(err instanceof Error ? err.message : "Could not load comments.");
    }
  }

  async function sendComment(): Promise<void> {
    if (!commentPost || !newComment.trim()) return;
    setSheetError(null);
    try {
      await vitalClient.addPostComment(commentPost.id, newComment.trim());
      setNewComment("");
      const res = await vitalClient.getPostComments(commentPost.id);
      setComments(res.items);
      await loadPulse();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not send comment.");
    }
  }

  async function searchPeople(qOverride?: string): Promise<void> {
    setSheetError(null);
    try {
      const res = await vitalClient.discoverUsers(qOverride ?? discoverQ);
      setAthletes(res.items);
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not search athletes.");
    }
  }

  async function toggleFollow(athlete: DiscoverAthlete): Promise<void> {
    setSheetError(null);
    try {
      if (athlete.is_chasing) {
        await vitalClient.unfollowUser(athlete.user_id);
      } else {
        await vitalClient.followUser(athlete.user_id);
      }
      await searchPeople();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not update follow status.");
    }
  }

  async function createQuickStory(): Promise<void> {
    setErrorMsg(null);
    try {
      await vitalClient.createStory("Showing up today!", "friends");
      await loadPulse();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not add story.");
    }
  }

  async function reactPost(postId: string): Promise<void> {
    try {
      triggerHaptic("light");
      await vitalClient.reactToPost(postId, "fire");
      await loadPulse();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send reaction.");
    }
  }

  async function reportPost(postId: string): Promise<void> {
    try {
      await vitalClient.reportContent("post", postId, "Reported from Pulse feed");
      triggerHaptic("light");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not report post.");
    }
  }

  async function toggleSavePost(postId: string): Promise<void> {
    try {
      await vitalClient.toggleSavePost(postId);
      await loadPulse();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save post.");
    }
  }

  return {
    tab,
    setTab,
    refreshing,
    errorMsg,
    sheetError,
    setSheetError,
    posts,
    stories,
    seenStories,
    setSeenStories,
    mutedClips,
    setMutedClips,
    showComposer,
    setShowComposer,
    publishing,
    postType,
    setPostType,
    caption,
    setCaption,
    cardMetric,
    setCardMetric,
    visibility,
    setVisibility,
    showDiscover,
    setShowDiscover,
    discoverQ,
    setDiscoverQ,
    athletes,
    commentPost,
    setCommentPost,
    comments,
    newComment,
    setNewComment,
    activeStory,
    setActiveStory,
    loadPulse,
    publishPost,
    openComments,
    sendComment,
    searchPeople,
    toggleFollow,
    createQuickStory,
    reactPost,
    reportPost,
    toggleSavePost,
  };
}
