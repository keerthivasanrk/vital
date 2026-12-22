import type { FeedPost, NutritionSummary } from "@/src/lib/api";

export interface TodayGamificationProfile {
  readonly total_xp: number;
  readonly level: number;
  readonly title: string;
  readonly rank_title?: string;
  readonly today_xp?: number;
  readonly is_demo?: boolean;
  readonly streaks: readonly {
    readonly category: string;
    readonly current_count: number;
    readonly recovery_grace_days_remaining?: number;
  }[];
}

export interface TodayWorkoutSummary {
  readonly id: string;
  readonly title: string;
  readonly training_style: string;
  readonly status: string;
  readonly session_minutes?: number | null;
  readonly is_demo?: boolean;
  readonly planned_exercises: readonly { readonly name: string }[];
}

export interface TodayChallengeSummary {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly participants: readonly unknown[];
}

export interface TodayNotificationItem {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly is_read?: boolean;
}

export interface TodayNutritionWithDemo extends NutritionSummary {
  readonly is_demo?: boolean;
}

export interface TodayFeedMove extends FeedPost {
  readonly author_rhythm_days?: number;
}
