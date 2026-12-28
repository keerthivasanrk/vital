import { useCallback, useRef, useState } from "react";
import type { DiscoverAthlete, PostCommentItem } from "@/src/components/pulse/PulseSheets";
import { usePulseMediaActions } from "@/src/components/pulse/usePulseMediaActions";
import {
  type FeedPost,
  type PostMediaType,
  type PostTypeV2,
  type StoryItemV2,
  vitalClient,
} from "@/src/lib/api";
import type { PostVisibility } from "@/src/lib/copy";

export type PulseTabId = "for_you" | "following" | "clips" | "saved";

export interface AttachedPostMedia {
  readonly storage_key: string;
  readonly signed_url: string;
  readonly media_type: PostMediaType;
  readonly storage_bucket: string;
  readonly duration_seconds?: number;
}

const SNAPSHOT_SAMPLE_BASE64 = "VklUQUxQT0xTRVNOQVBTSE9U";

export function usePulseState(currentUserId: string | null) {
  const [tab, setTab] = useState<PulseTabId>("for_you");
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [stories, setStories] = useState<StoryItemV2[]>([]);
  const [seenStories, setSeenStories] = useState<Record<string, boolean>>({});
  const [mutedClips, setMutedClips] = useState(true);
  const [dataSaver, setDataSaver] = useState(true);
  const seededOnceRef = useRef(false);

  const [showComposer, setShowComposer] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [postType, setPostTypeState] = useState<PostTypeV2>("flex");
  const [caption, setCaption] = useState("");
  const [cardMetric, setCardMetric] = useState("Workout Completed · +50 XP");
  const [visibility, setVisibility] = useState<PostVisibility>("friends");
  const [macrosVisible, setMacrosVisible] = useState(false);
  const [blurPreview, setBlurPreview] = useState(false);
  const [attachedMedia, setAttachedMedia] = useState<AttachedPostMedia | null>(null);

  const [showDiscover, setShowDiscover] = useState(false);
  const [discoverQ, setDiscoverQ] = useState("");
  const [athletes, setAthletes] = useState<DiscoverAthlete[]>([]);
  const [commentPost, setCommentPost] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<PostCommentItem[]>([]);
  const [newComment, setNewComment] = useState("");

  function setPostType(next: PostTypeV2): void {
    setPostTypeState(next);
    if (next === "meal") setMacrosVisible(false);
    if (next === "transformation" || next === "progress_photo") setBlurPreview(true);
    else if (next !== "general") setBlurPreview(false);
  }

  const loadPulse = useCallback(async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const fetchFeed = () =>
        tab === "saved"
          ? vitalClient.getFeed("for_you", { savedOnly: true })
          : vitalClient.getFeed(tab);
      let [feedRes, storyRes] = await Promise.all([fetchFeed(), vitalClient.getStories()]);

      if (
        tab === "for_you" &&
        feedRes.items.length === 0 &&
        !seededOnceRef.current &&
        typeof vitalClient.seedColdStart === "function"
      ) {
        seededOnceRef.current = true;
        try {
          await vitalClient.seedColdStart();
          [feedRes, storyRes] = await Promise.all([fetchFeed(), vitalClient.getStories()]);
        } catch {
          // Cold-start seeding is best-effort; show empty state if unavailable
        }
      }
      setPosts(feedRes.items);
      setStories(storyRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Pulse feed.");
    } finally {
      setRefreshing(false);
    }
  }, [tab]);

  const actions = usePulseMediaActions({
    currentUserId,
    loadPulse,
    setPosts,
    setComments,
    setSeenStories,
    setErrorMsg,
    setSheetError,
  });

  async function attachSnapshotMedia(kind: "image" | "video"): Promise<void> {
    if (uploadingMedia) return;
    setUploadingMedia(true);
    setSheetError(null);
    try {
      const isVideo = kind === "video";
      const desc = await vitalClient.createMediaUploadUrl({
        filename: isVideo ? "pulse-clip.mp4" : "pulse-snapshot.jpg",
        content_type: isVideo ? "video/mp4" : "image/jpeg",
        media_type: kind,
      });
      const uploaded = await vitalClient.uploadSocialMedia({
        storage_key: desc.storage_key,
        upload_token: desc.upload_token,
        content_base64: SNAPSHOT_SAMPLE_BASE64,
      });
      setAttachedMedia({
        storage_key: uploaded.storage_key,
        signed_url: uploaded.signed_url,
        media_type: kind,
        storage_bucket: uploaded.storage_bucket,
        duration_seconds: isVideo ? 15 : undefined,
      });
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not attach media.");
    } finally {
      setUploadingMedia(false);
    }
  }

  async function publishPost(): Promise<void> {
    if (!caption.trim() || publishing) return;
    setPublishing(true);
    setSheetError(null);
    try {
      await vitalClient.createPost({
        post_type: postType,
        caption: caption.trim(),
        visibility,
        macros_visible: postType === "meal" ? macrosVisible : undefined,
        blur_preview: blurPreview,
        achievement_card:
          postType === "flex" || postType === "milestone" || postType === "meal"
            ? {
                title: postType === "meal" ? "FUEL Check-In" : "VITAL Flex",
                metric: cardMetric,
                ...(postType === "meal" && macrosVisible ? { calories: 480, protein_g: 28 } : {}),
              }
            : undefined,
        clip_metadata:
          postType === "clip"
            ? { duration_sec: 15, category: "training", title: caption.trim().slice(0, 48) }
            : undefined,
        media_keys: attachedMedia
          ? [
              {
                storage_key: attachedMedia.storage_key,
                media_type: attachedMedia.media_type,
                storage_bucket: attachedMedia.storage_bucket,
                duration_seconds: attachedMedia.duration_seconds,
                status: "ready",
              },
            ]
          : undefined,
      });
      setCaption("");
      setAttachedMedia(null);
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
      const query = qOverride ?? discoverQ;
      const res = await vitalClient.discoverUsers(query);
      if (res.items.length > 0 || query.trim()) {
        setAthletes(res.items);
        return;
      }
      if (typeof vitalClient.getSuggestedChasers === "function") {
        const sug = await vitalClient.getSuggestedChasers(10);
        setAthletes(sug.items.map((s) => ({ ...s, is_chasing: false })));
      }
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not search athletes.");
    }
  }

  async function toggleFollow(athlete: DiscoverAthlete): Promise<void> {
    setSheetError(null);
    try {
      if (athlete.is_chasing) await vitalClient.unfollowUser(athlete.user_id);
      else await vitalClient.followUser(athlete.user_id);
      await searchPeople();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not update follow status.");
    }
  }

  return {
    tab, setTab, refreshing, errorMsg, sheetError, setSheetError, posts, stories, seenStories,
    mutedClips, setMutedClips, dataSaver, setDataSaver, showComposer, setShowComposer, publishing,
    uploadingMedia, postType, setPostType, caption, setCaption, cardMetric, setCardMetric,
    visibility, setVisibility, macrosVisible, setMacrosVisible, blurPreview, setBlurPreview,
    attachedMedia, setAttachedMedia, attachSnapshotMedia, showDiscover, setShowDiscover, discoverQ,
    setDiscoverQ, athletes, commentPost, setCommentPost, comments, newComment, setNewComment,
    loadPulse, publishPost, openComments, sendComment, searchPeople, toggleFollow, ...actions,
  };
}
