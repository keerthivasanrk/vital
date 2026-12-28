import type { SocialUserProfile } from "@/src/lib/api/socialPlatformTypes";

export type LeaderboardScope = "global" | "friends" | "city";

export interface UserShowcaseResponse extends SocialUserProfile {
  readonly deep_link: string;
  readonly is_verified_coach: boolean;
  readonly highlights: readonly string[];
  readonly milestone_posts: readonly {
    readonly id: string;
    readonly post_type: string;
    readonly caption: string;
    readonly visibility: string;
    readonly achievement_card?: { readonly title?: string; readonly metric?: string } | null;
    readonly created_at: string;
  }[];
  readonly stats: {
    readonly workouts_completed: number;
    readonly prs_count: number;
    readonly chasers_count: number;
    readonly chasing_count: number;
  };
  readonly privacy_notice: string;
}

export interface CrewSprintSummary {
  readonly id: string;
  readonly title: string;
  readonly division: string;
  readonly start_date: string;
  readonly end_date: string;
}

export interface CrewItem {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly description: string;
  readonly invite_code: string | null;
  readonly is_official: boolean;
  readonly member_count: number;
  readonly joined: boolean;
  readonly active_sprint: CrewSprintSummary | null;
}

export interface CrewSprintEntry {
  readonly rank: number;
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
  readonly points: number;
  readonly healthy_days: number;
}

export interface CrewSprint {
  readonly sprint_id: string;
  readonly community_id: string;
  readonly title: string;
  readonly goal_type: string;
  readonly target_score: number;
  readonly start_date: string;
  readonly end_date: string;
  readonly division: string;
  readonly divisions: readonly string[];
  readonly team_points: number;
  readonly team_healthy_days: number;
  readonly entries: readonly CrewSprintEntry[];
}

export interface BattleStandingEntry {
  readonly rank: number;
  readonly user_id: string;
  readonly display_name: string;
  readonly username: string | null;
  readonly baseline_value: number;
  readonly current_value: number;
  readonly improvement_delta: number;
  readonly improvement_pct: number;
  readonly handicap_score: number;
  readonly score: number;
  readonly verification_tier: string;
}

export interface BattleStandings {
  readonly challenge_id: string;
  readonly title: string;
  readonly category: string;
  readonly visibility: string;
  readonly handicap_mode: string;
  readonly is_active: boolean;
  readonly start_date: string;
  readonly end_date: string;
  readonly entries: readonly BattleStandingEntry[];
}

export interface ChallengeInvite {
  readonly id: string;
  readonly challenge_id: string;
  readonly challenge_title: string;
  readonly category: string;
  readonly visibility: string;
  readonly handicap_mode: string;
  readonly invite_code: string | null;
  readonly inviter_user_id: string;
  readonly inviter_name: string;
  readonly status: "pending" | "accepted" | "declined" | string;
  readonly created_at: string;
  readonly responded_at: string | null;
}

export interface SocialInvite {
  readonly id: string;
  readonly code: string;
  readonly invite_type: "crew" | "chaser" | "battle" | string;
  readonly target_id: string | null;
  readonly deep_link: string;
  readonly max_uses: number;
  readonly uses_count: number;
  readonly expires_at: string;
}

export interface ModerationAppealItem {
  readonly id: string;
  readonly report_id: string | null;
  readonly target_type: string;
  readonly target_id: string;
  readonly status: string;
  readonly resolution_note?: string | null;
  readonly sla_due_at: string;
  readonly created_at: string;
}

export interface SubmittedReportItem {
  readonly id: string;
  readonly target_type: string;
  readonly target_id: string;
  readonly status: string;
  readonly priority_tier: string;
  readonly sla_due_at: string;
  readonly created_at: string;
}

export interface GrievanceOfficerInfo {
  readonly name: string;
  readonly email: string;
  readonly address: string;
  readonly sla_policy: string;
  readonly tele_manas_helpline: string;
}

export interface MyModerationStatusResponse {
  readonly submitted_reports: readonly SubmittedReportItem[];
  readonly moderated_posts: readonly { readonly id: string; readonly post_type: string; readonly created_at: string }[];
  readonly appeals: readonly ModerationAppealItem[];
  readonly grievance_officer: GrievanceOfficerInfo;
}

export interface LeaderboardEntryV2 {
  readonly rank: number;
  readonly user_id?: string;
  readonly display_name: string;
  readonly level: number;
  readonly title?: string;
  readonly score: number;
  readonly verification_tier?: string;
  readonly leaderboard_verified?: boolean;
}

export type BattleCategory =
  | "consistency"
  | "steps"
  | "hydration"
  | "workouts"
  | "calisthenics"
  | "prs";

export type BattleVisibility = "private" | "friends" | "public" | "crew";
export type HandicapMode = "improvement" | "raw";

export interface ChallengeParticipantItem {
  readonly user_id: string;
  readonly score: number;
}

export interface ChallengeItemV2 {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly challenge_type: string;
  readonly visibility?: BattleVisibility | string;
  readonly handicap_mode?: HandicapMode | string;
  readonly is_template?: boolean;
  readonly invite_code?: string | null;
  readonly creator_user_id?: string;
  readonly start_date?: string;
  readonly end_date?: string;
  readonly participants: readonly ChallengeParticipantItem[];
}

export interface CreateBattleInput {
  readonly title: string;
  readonly category?: BattleCategory;
  readonly visibility?: BattleVisibility;
  readonly handicap_mode?: HandicapMode;
  readonly duration_days?: number;
  readonly invitee_user_ids?: readonly string[];
}
