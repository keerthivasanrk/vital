import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import { createSocialPlatformPhase6CommunityMethods } from "@/src/lib/api/socialPlatformPhase6Community";
import type {
  ChatConfigResponse,
  CreatedPostResponse,
  FeedPostCreateInput,
  FollowRequestItem,
  MediaUploadResult,
  MediaUploadUrlResponse,
  MessageRequestAction,
  MutedUserItem,
  PostMediaType,
  ReportTargetType,
  StoryItemV2,
  StoryViewerItem,
  SuggestedChaserItem,
  UserShowcaseResponse,
} from "@/src/lib/api/socialPlatformPhase6Types";
import type { FeedPost } from "@/src/lib/api/socialPlatformTypes";

export function createSocialPlatformPhase6Methods(transport: VitalHttpTransport) {
  return {
    getFeed(
      tab: "for_you" | "following" | "clips" = "for_you",
      options?: {
        readonly limit?: number;
        readonly offset?: number;
        readonly savedOnly?: boolean;
        readonly communityId?: string;
      }
    ) {
      const qs = new URLSearchParams({ tab });
      if (options?.limit !== undefined) qs.set("limit", String(options.limit));
      if (options?.offset !== undefined) qs.set("offset", String(options.offset));
      if (options?.savedOnly) qs.set("saved_only", "true");
      if (options?.communityId) qs.set("community_id", options.communityId);
      return transport.request<{ items: FeedPost[]; tab: string }>(`/social/feed?${qs.toString()}`);
    },

    getStories() {
      return transport.request<StoryItemV2[]>("/social/stories");
    },

    createStory(
      title: string,
      visibility: "friends" | "public" | "private" = "friends",
      options?: {
        readonly cardPayload?: Record<string, unknown>;
        readonly mediaKey?: string | null;
        readonly stickers?: readonly string[];
      }
    ) {
      return transport.request<StoryItemV2>("/social/stories", {
        method: "POST",
        body: JSON.stringify({
          title,
          visibility,
          ...(options?.cardPayload ? { card_payload: options.cardPayload } : {}),
          ...(options?.mediaKey ? { media_key: options.mediaKey } : {}),
          ...(options?.stickers ? { stickers: options.stickers } : {}),
        }),
      });
    },

    createPost(payload: FeedPostCreateInput) {
      return transport.request<CreatedPostResponse>("/social/posts", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    deletePost(postId: string) {
      return transport.request<{ deleted: boolean; post_id: string }>(
        `/social/posts/${encodeURIComponent(postId)}`,
        { method: "DELETE" }
      );
    },

    deletePostReaction(postId: string) {
      return transport.request<{ post_id: string; removed: boolean }>(
        `/social/posts/${encodeURIComponent(postId)}/reaction`,
        { method: "DELETE" }
      );
    },

    deletePostComment(postId: string, commentId: string) {
      return transport.request<{ deleted: boolean; comment_id: string }>(
        `/social/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
        { method: "DELETE" }
      );
    },

    reportContent(target_type: ReportTargetType, target_id: string, reason: string) {
      return transport.request<{
        id: string;
        status: string;
        priority_tier: string;
        sla_due_at: string;
        helpline_notice?: string;
      }>("/social/reports", {
        method: "POST",
        body: JSON.stringify({ target_type, target_id, reason }),
      });
    },

    createMediaUploadUrl(payload: {
      readonly filename: string;
      readonly content_type?: string;
      readonly media_type?: PostMediaType;
    }) {
      return transport.request<MediaUploadUrlResponse>("/social/media/upload-url", {
        method: "POST",
        body: JSON.stringify({
          filename: payload.filename,
          content_type: payload.content_type ?? "image/jpeg",
          media_type: payload.media_type ?? "image",
        }),
      });
    },

    uploadSocialMedia(payload: {
      readonly storage_key: string;
      readonly upload_token?: string | null;
      readonly content_base64: string;
    }) {
      return transport.request<MediaUploadResult>("/social/media/upload", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    viewStory(storyId: string) {
      return transport.request<{ story_id: string; viewed: boolean; view_count: number }>(
        `/social/stories/${encodeURIComponent(storyId)}/view`,
        { method: "POST" }
      );
    },

    getStoryViews(storyId: string) {
      return transport.request<{ items: StoryViewerItem[] }>(
        `/social/stories/${encodeURIComponent(storyId)}/views`
      );
    },

    getFollowRequests() {
      return transport.request<{ items: FollowRequestItem[] }>("/social/follow-requests");
    },

    respondFollowRequest(requestId: string, action: "accept" | "reject") {
      return transport.request<{ id: string; follower_user_id: string; status: string }>(
        `/social/follow-requests/${encodeURIComponent(requestId)}/respond`,
        { method: "POST", body: JSON.stringify({ action }) }
      );
    },

    removeChaser(followerUserId: string) {
      return transport.request<{ removed_user_id: string; removed: boolean }>(
        `/social/chasers/${encodeURIComponent(followerUserId)}`,
        { method: "DELETE" }
      );
    },

    getMutedUsers() {
      return transport.request<{ items: MutedUserItem[] }>("/social/mutes");
    },

    muteUser(targetUserId: string) {
      return transport.request<{ muted_user_id: string; muted: boolean }>(
        `/social/mutes/${encodeURIComponent(targetUserId)}`,
        { method: "POST" }
      );
    },

    unmuteUser(targetUserId: string) {
      return transport.request<{ muted_user_id: string; muted: boolean }>(
        `/social/mutes/${encodeURIComponent(targetUserId)}`,
        { method: "DELETE" }
      );
    },

    getSuggestedChasers(limit = 15) {
      return transport.request<{ items: SuggestedChaserItem[] }>(
        `/social/users/suggestions?limit=${encodeURIComponent(String(limit))}`
      );
    },

    getUserShowcase(targetUserId: string) {
      return transport.request<UserShowcaseResponse>(
        `/social/users/${encodeURIComponent(targetUserId)}/showcase`
      );
    },

    getChatConfig() {
      return transport.request<ChatConfigResponse>("/social/inbox/chat-config");
    },

    respondConversationRequest(convId: string, action: MessageRequestAction) {
      return transport.request<{ conversation_id: string; participant_status: string; is_muted: boolean }>(
        `/social/inbox/conversations/${encodeURIComponent(convId)}/respond`,
        { method: "POST", body: JSON.stringify({ action }) }
      );
    },

    muteConversation(convId: string, muted?: boolean) {
      return transport.request<{ conversation_id: string; is_muted: boolean; participant_status: string }>(
        `/social/inbox/conversations/${encodeURIComponent(convId)}/mute`,
        { method: "POST", body: JSON.stringify(muted === undefined ? {} : { muted }) }
      );
    },

    reactInboxMessage(messageId: string, reaction = "cheer") {
      return transport.request<{
        message_id: string;
        conversation_id: string;
        user_id: string;
        reaction: string;
      }>(`/social/inbox/messages/${encodeURIComponent(messageId)}/reaction`, {
        method: "POST",
        body: JSON.stringify({ reaction }),
      });
    },

    ...createSocialPlatformPhase6CommunityMethods(transport),
  };
}
