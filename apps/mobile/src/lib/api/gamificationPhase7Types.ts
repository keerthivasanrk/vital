export type TrophyCategory =
  | "consistency"
  | "strength"
  | "endurance"
  | "nutrition"
  | "hydration"
  | "community"
  | "exploration";

export type TrophyCategoryFilter = "all" | TrophyCategory;
export type TrophyTier = "bronze" | "silver" | "gold" | "platinum";
export type TrophyRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export interface TrophyItem {
  readonly id: string;
  readonly code: string;
  readonly category: TrophyCategory | string;
  readonly name: string;
  readonly description: string;
  readonly tier: TrophyTier | string;
  readonly rarity: TrophyRarity | string;
  readonly is_secret: boolean;
  readonly icon_key: string;
  readonly target_value: number;
  readonly progress_value: number;
  readonly xp_bonus: number;
  readonly unlocked: boolean;
  readonly unlocked_at: string | null;
}

export interface TrophyCatalogResponse {
  readonly items: readonly TrophyItem[];
  readonly total_trophies: number;
  readonly unlocked_count: number;
}

export type RhythmStatus = "paused" | "rest_day" | "active" | "ready";

export interface OvertrainingGuardrail {
  readonly triggered: boolean;
  readonly notice: string | null;
  readonly suggested_action: string | null;
  readonly recent_workouts_7d: number;
  readonly recent_recovery_sessions_7d: number;
}

export interface RhythmSummaryResponse {
  readonly status: RhythmStatus | string;
  readonly rhythm_label: string;
  readonly comeback_message: string | null;
  readonly rhythm_days: number;
  readonly longest_rhythm_days: number;
  readonly weekly_goal_days: number;
  readonly weekly_healthy_days: number;
  readonly weekly_progress_pct: number;
  readonly recovery_passes_remaining: number;
  readonly grace_refill_month: string | null;
  readonly is_planned_recovery_day_today: boolean;
  readonly planned_recovery_days_total: number;
  readonly today_momentum_pct: number;
  readonly pass_applied_today: boolean;
  readonly last_active_date: string | null;
  readonly paused_at: string | null;
  readonly overtraining_guardrail: OvertrainingGuardrail;
  readonly already_applied?: boolean;
}

export type CosmeticRewardType = "frame" | "badge" | "theme" | "orb_skin" | "flex_style";
export type RankTitle = "Beginner" | "Mover" | "Builder" | "Athlete" | "Elite" | "Legend";

export interface RewardLevelTier {
  readonly min_level: number;
  readonly title: RankTitle | string;
  readonly xp_required: number;
  readonly unlocked: boolean;
}

export interface CosmeticRewardItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly reward_type: CosmeticRewardType | string;
  readonly slot: string;
  readonly required_level: number;
  readonly is_competitive_advantage: boolean;
  readonly unlocked: boolean;
  readonly is_equipped: boolean;
  readonly equipped_slot: string | null;
  readonly unlocked_at: string | null;
}

export interface RewardsCatalogResponse {
  readonly level: number;
  readonly title: RankTitle | string;
  readonly total_xp: number;
  readonly levels: readonly RewardLevelTier[];
  readonly equipped: Readonly<Record<string, string>>;
  readonly items: readonly CosmeticRewardItem[];
}

export interface EquipRewardResponse {
  readonly equipped: boolean;
  readonly code: string;
  readonly title: string;
  readonly slot: string;
  readonly is_competitive_advantage: boolean;
}

export interface DailyDropClaimRecord {
  readonly id: string;
  readonly local_date: string;
  readonly drop_kind: string;
  readonly reward_code: string | null;
  readonly xp_awarded: number;
  readonly created_at: string;
}

export interface DailyDropStatusResponse {
  readonly enabled: boolean;
  readonly local_date: string;
  readonly eligible: boolean;
  readonly completed_logs_today: number;
  readonly claimed_today: boolean;
  readonly xp_reward: number;
  readonly claim: DailyDropClaimRecord | null;
}

export interface DailyDropClaimResponse {
  readonly claimed: boolean;
  readonly local_date: string;
  readonly drop_kind: string;
  readonly xp_awarded: number;
  readonly total_xp: number;
  readonly level: number;
  readonly title: string;
  readonly message: string;
}

export type LeagueDivision = "Open" | "Pace" | "Stride" | "Peak";

export interface SeasonSummary {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly theme_key: string;
  readonly start_date: string;
  readonly end_date: string;
  readonly cosmetic_reward_code: string | null;
}

export interface LeagueStandingEntry {
  readonly rank: number;
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
  readonly division: LeagueDivision | string;
  readonly weekly_xp: number;
  readonly healthy_days: number;
  readonly promoted: boolean;
}

export interface LeagueOverviewResponse {
  readonly season: SeasonSummary;
  readonly week_key: string;
  readonly opted_in: boolean;
  readonly division: LeagueDivision | string;
  readonly divisions: readonly string[];
  readonly encouragement: string;
  readonly my_standing: LeagueStandingEntry | null;
  readonly entries: readonly LeagueStandingEntry[];
}

export type FlexCardKind = "rhythm_milestone" | "rhythm" | "pr" | "level" | "league" | "battle";
export type FlexCardStyleKey = "aura_dark" | "aura_lime" | "flex_aura_prism";

export interface FlexCardCreateInput {
  readonly card_kind: FlexCardKind | string;
  readonly template_key: FlexCardStyleKey | string;
  readonly title?: string | null;
  readonly metric_summary?: string | null;
  readonly hide_body_weight?: boolean;
}

export interface FlexCardItem {
  readonly id: string;
  readonly template_key: string;
  readonly card_kind: string;
  readonly title: string;
  readonly metric_summary: string;
  readonly hide_body_weight: boolean;
  readonly no_numbers_mode: boolean;
  readonly verification_tier: string;
  readonly skia_render_spec: {
    readonly theme: string;
    readonly badge: string;
    readonly privacy_mask_weight: boolean;
  };
  readonly created_at: string;
}

export interface FlexCardListResponse {
  readonly items: readonly FlexCardItem[];
}

export interface WidgetSnapshotResponse {
  readonly local_date: string;
  readonly widgets_live_activities_enabled: boolean;
  readonly no_numbers_mode: boolean;
  readonly is_planned_recovery_day: boolean;
  readonly momentum_pct: number | null;
  readonly rhythm_days: number | null;
  readonly recovery_passes_remaining: number | null;
  readonly hydration_ml: number | null;
  readonly hydration_target_ml: number | null;
  readonly active_workout_title: string | null;
  readonly active_workout_status: string | null;
  readonly status_summary: string;
}
