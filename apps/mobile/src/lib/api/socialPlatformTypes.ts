export interface FeatureFlagsResponse {
  readonly flags: Record<string, boolean>;
  readonly items: readonly {
    readonly key: string;
    readonly enabled: boolean;
    readonly description: string;
  }[];
}

export interface FeedPost {
  readonly id: string;
  readonly user_id: string;
  readonly author_name: string;
  readonly author_username?: string | null;
  readonly post_type: string;
  readonly caption: string;
  readonly visibility: string;
  readonly achievement_card?: { readonly title?: string; readonly metric?: string; readonly template?: string } | null;
  readonly clip_metadata?: { readonly duration_sec?: number; readonly category?: string; readonly title?: string } | null;
  readonly reactions_count: number;
  readonly comments_count: number;
  readonly user_reaction?: string | null;
  readonly is_saved?: boolean;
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
  readonly last_message: string | null;
  readonly last_message_type: string | null;
  readonly updated_at: string;
}

export interface InboxMessage {
  readonly id: string;
  readonly sender_user_id: string;
  readonly sender_name: string;
  readonly message_type: string;
  readonly content: string;
  readonly attachment?: Record<string, unknown> | null;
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
