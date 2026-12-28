import type {
  FeedPost,
  InboxConversation,
  InboxMessage,
  PostMediaItem,
} from "@/src/lib/api/socialPlatformTypes";

export * from "@/src/lib/api/socialPlatformPhase6ExtraTypes";

export type PostMediaType = "image" | "video" | "caption_vtt";
export type PostMediaStatus = "processing" | "ready" | "failed";
export type PostTypeV2 =
  | "flex"
  | "workout"
  | "meal"
  | "milestone"
  | "transformation"
  | "progress_photo"
  | "clip"
  | "general";
export type PostVisibilityV2 = "default" | "public" | "friends" | "private";
export type StoryStickerPayload = "Momentum" | "Rhythm" | "PR" | "Level" | string;
export type MessageRequestAction = "accept" | "decline" | "block";
export type MessageRequestStatus = "pending" | "accepted" | "declined";
export type ReportTargetType = "post" | "clip" | "story" | "comment" | "message" | "user";

export interface MediaAttachmentInput {
  readonly storage_key: string;
  readonly media_type: PostMediaType;
  readonly storage_bucket?: string | null;
  readonly thumbnail_key?: string | null;
  readonly caption_vtt_key?: string | null;
  readonly provider_asset_id?: string | null;
  readonly duration_seconds?: number | null;
  readonly status?: PostMediaStatus;
}

export interface MediaUploadUrlResponse {
  readonly provider: string;
  readonly upload_url: string;
  readonly storage_bucket: string;
  readonly storage_key: string;
  readonly upload_token: string;
  readonly signed_url: string;
  readonly content_type: string;
  readonly media_type: PostMediaType | string;
  readonly status: string;
  readonly provider_asset_id?: string | null;
}

export interface MediaUploadResult {
  readonly storage_bucket: string;
  readonly storage_key: string;
  readonly signed_url: string;
  readonly bytes_written: number;
  readonly content_type: string;
}

export interface FeedPostCreateInput {
  readonly post_type: PostTypeV2;
  readonly caption: string;
  readonly visibility: PostVisibilityV2;
  readonly community_id?: string | null;
  readonly achievement_card?: {
    readonly title?: string;
    readonly metric?: string;
    readonly template?: string;
    readonly [key: string]: unknown;
  } | null;
  readonly clip_metadata?: {
    readonly duration_sec?: number;
    readonly category?: string;
    readonly title?: string;
    readonly [key: string]: unknown;
  } | null;
  readonly macros_visible?: boolean | null;
  readonly blur_preview?: boolean | null;
  readonly media_keys?: readonly MediaAttachmentInput[] | null;
}

export interface CreatedPostResponse {
  readonly id: string;
  readonly post_type: string;
  readonly caption: string;
  readonly visibility: string;
  readonly macros_visible: boolean;
  readonly blur_preview: boolean;
  readonly is_sample: boolean;
  readonly is_hidden: boolean;
  readonly wellbeing_score: number;
  readonly achievement_card?: Record<string, unknown> | null;
  readonly clip_metadata?: Record<string, unknown> | null;
  readonly media: readonly PostMediaItem[];
  readonly created_at: string;
  readonly safety_notice?: { readonly helpline: string; readonly tele_manas_number: string };
}

export type FeedPostV2 = FeedPost;

export interface StoryCardPayload {
  readonly stickers?: readonly StoryStickerPayload[];
  readonly media_key?: string | null;
  readonly media_url?: string | null;
  readonly is_sample?: boolean;
  readonly badge?: string;
  readonly [key: string]: unknown;
}

export interface StoryItemV2 {
  readonly id: string;
  readonly user_id: string;
  readonly author_name: string;
  readonly author_username?: string | null;
  readonly title: string;
  readonly card_payload: StoryCardPayload;
  readonly view_count?: number;
  readonly viewer_has_viewed?: boolean;
  readonly expires_at?: string;
}

export interface StoryViewerItem {
  readonly viewer_user_id: string;
  readonly display_name: string;
  readonly viewed_at: string;
}

export interface FollowRequestItem {
  readonly id: string;
  readonly follower_user_id: string;
  readonly display_name: string;
  readonly username: string | null;
  readonly status: "pending" | "accepted" | "rejected" | string;
  readonly created_at: string;
}

export interface MutedUserItem {
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
  readonly muted_at: string;
}

export interface SuggestedChaserItem {
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
  readonly bio: string | null;
  readonly level: number;
  readonly rank_title: string;
  readonly mutual_chasers_count: number;
  readonly shared_goal: string | null;
  readonly is_coach: boolean;
}

export interface ChatConfigResponse {
  readonly provider: "inhouse_ws" | "stream_chat" | string;
  readonly ws_path: string;
  readonly legacy_ws_path?: string;
  readonly stream_sdk_enabled: boolean;
  readonly stream_api_key: string | null;
  readonly stream_user_token: string | null;
}

export type ConversationItemV2 = InboxConversation;
export type MessageItem = InboxMessage;
