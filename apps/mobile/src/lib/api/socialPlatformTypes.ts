export interface FeatureFlagsResponse {
  readonly flags: Record<string, boolean>;
  readonly items: readonly {
    readonly key: string;
    readonly enabled: boolean;
    readonly description: string;
  }[];
}

export interface PostMediaItem {
  readonly id: string;
  readonly media_type: "image" | "video" | "caption_vtt" | string;
  readonly url: string;
  readonly thumbnail_url?: string | null;
  readonly caption_vtt_url?: string | null;
  readonly duration_seconds?: number | null;
  readonly provider_asset_id?: string | null;
  readonly status: "processing" | "ready" | "failed" | string;
}

export interface SuspiciousLinkWarning {
  readonly url: string;
  readonly domain: string;
  readonly reason: string;
}

export interface InboxMessageReaction {
  readonly user_id: string;
  readonly reaction: string;
}

export interface FeedPost {
  readonly id: string;
  readonly user_id: string;
  readonly author_name: string;
  readonly author_username?: string | null;
  readonly is_coach?: boolean;
  readonly post_type: string;
  readonly caption: string;
  readonly visibility: string;
  readonly community_id?: string | null;
  readonly achievement_card?: { readonly title?: string; readonly metric?: string; readonly template?: string; readonly badge?: string } | null;
  readonly clip_metadata?: { readonly duration_sec?: number; readonly category?: string; readonly title?: string; readonly is_sample?: boolean } | null;
  readonly macros_visible?: boolean;
  readonly blur_preview?: boolean;
  readonly is_sample?: boolean;
  readonly wellbeing_score?: number;
  readonly media?: readonly PostMediaItem[];
  readonly reactions_count: number;
  readonly comments_count: number;
  readonly user_reaction?: string | null;
  readonly is_saved?: boolean;
  readonly rank_score?: number;
  readonly created_at: string;
}

export interface SocialUserProfile {
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
  readonly bio: string | null;
  readonly location_city: string | null;
  readonly fitness_interests: string[];
  readonly profile_theme: string;
  readonly is_private_account: boolean;
  readonly chasers_count: number;
  readonly chasing_count: number;
  readonly is_chasing: boolean;
  readonly follow_status?: string;
  readonly is_coach?: boolean;
  readonly level: number;
  readonly rank_title: string;
  readonly total_xp: number;
  readonly achievements: { readonly code: string; readonly name: string; readonly description: string; readonly category: string }[];
  readonly personal_records: { readonly exercise_name: string; readonly value: number; readonly record_type: string }[];
  readonly posts: {
    readonly id: string;
    readonly post_type: string;
    readonly caption: string;
    readonly visibility: string;
    readonly achievement_card?: { readonly title?: string; readonly metric?: string } | null;
    readonly created_at: string;
  }[];
}

export interface InboxConversation {
  readonly id: string;
  readonly title: string;
  readonly is_group: boolean;
  readonly status: string;
  readonly participant_status?: string;
  readonly is_muted?: boolean;
  readonly unread_hint?: boolean;
  readonly has_coach_badge?: boolean;
  readonly last_message: string | null;
  readonly last_message_preview?: string | null;
  readonly last_message_type: string | null;
  readonly warning?: string | null;
  readonly updated_at: string;
}

export interface InboxMessage {
  readonly id: string;
  readonly sender_user_id: string;
  readonly sender_name: string;
  readonly sender_is_coach?: boolean;
  readonly message_type: string;
  readonly content: string;
  readonly attachment?: Record<string, unknown> | null;
  readonly link_warning?: boolean;
  readonly suspicious_links?: readonly SuspiciousLinkWarning[];
  readonly reactions?: readonly InboxMessageReaction[];
  readonly created_at: string;
}

export interface CoachPendingAction {
  readonly action_id: string;
  readonly action_type: string;
  readonly title: string;
  readonly summary: string;
  readonly requires_confirmation: boolean;
  readonly payload: Record<string, unknown>;
}
