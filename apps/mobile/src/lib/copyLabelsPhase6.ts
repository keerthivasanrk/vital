export type ReportPriorityTier =
  | "critical_child_safety"
  | "self_harm_ed"
  | "urgent_24h"
  | "standard_15d";

export type ModerationStatusLabel =
  | "open"
  | "pending"
  | "in_review"
  | "actioned"
  | "hidden"
  | "dismissed"
  | "resolved"
  | "escalated";

export type AppealDecisionLabel = "pending" | "upheld" | "overturned" | "accepted" | "rejected";
export type CrewSprintDivisionLabel = "open" | "bronze" | "silver" | "gold";
export type BattleVerificationTierLabel =
  | "pose_verified"
  | "camera_verified"
  | "sensor_verified"
  | "logged";
export type MessageRequestStatusLabel = "pending" | "accepted" | "declined";
export type LeaderboardScopeLabel = "global" | "friends" | "city";
export type PostTypePhase6Label = "progress_photo" | "transformation";
export type BattleCategoryLabel =
  | "consistency"
  | "steps"
  | "hydration"
  | "workouts"
  | "calisthenics"
  | "prs";
export type BattleVisibilityLabel = "private" | "friends" | "public" | "crew";
export type HandicapModeLabel = "improvement" | "raw";
export type AllowMessagesFromLabel = "chasers" | "friends" | "everyone" | "none";
export type FollowRequestStatusLabel = "pending" | "accepted" | "rejected";

export const REPORT_PRIORITY_TIER_LABELS: Readonly<Record<ReportPriorityTier, string>> = {
  critical_child_safety: "Critical Safety (1h SLA)",
  self_harm_ed: "Care & Support (2h SLA)",
  urgent_24h: "Urgent Review (24h SLA)",
  standard_15d: "Standard Review (15d SLA)",
};

export const MODERATION_STATUS_LABELS: Readonly<Record<ModerationStatusLabel, string>> = {
  open: "Under Review",
  pending: "Pending Review",
  in_review: "In Review",
  actioned: "Action Taken",
  hidden: "Hidden",
  dismissed: "No Action Needed",
  resolved: "Resolved",
  escalated: "Escalated",
};

export const APPEAL_DECISION_LABELS: Readonly<Record<AppealDecisionLabel, string>> = {
  pending: "Under Appeal Review",
  upheld: "Decision Upheld",
  overturned: "Restored (Overturned)",
  accepted: "Restored",
  rejected: "Decision Upheld",
};

export const CREW_SPRINT_DIVISION_LABELS: Readonly<Record<CrewSprintDivisionLabel, string>> = {
  open: "Open Division",
  bronze: "Bronze Division",
  silver: "Silver Division",
  gold: "Gold Division",
};

export const BATTLE_VERIFICATION_TIER_LABELS: Readonly<
  Record<BattleVerificationTierLabel, string>
> = {
  pose_verified: "Pose Verified",
  camera_verified: "Camera Verified",
  sensor_verified: "Sensor Verified",
  logged: "Self-Logged",
};

export const MESSAGE_REQUEST_STATUS_LABELS: Readonly<
  Record<MessageRequestStatusLabel, string>
> = {
  pending: "Message Request",
  accepted: "Accepted",
  declined: "Declined",
};

export const LEADERBOARD_SCOPE_LABELS: Readonly<Record<LeaderboardScopeLabel, string>> = {
  global: "Global",
  friends: "Chasers & Friends",
  city: "Your City",
};

export const BATTLE_CATEGORY_LABELS: Readonly<Record<BattleCategoryLabel, string>> = {
  consistency: "Consistency",
  steps: "Steps",
  hydration: "Hydration",
  workouts: "Workouts",
  calisthenics: "Calisthenics",
  prs: "Personal Records",
};

export const BATTLE_VISIBILITY_LABELS: Readonly<Record<BattleVisibilityLabel, string>> = {
  private: "Private (Invite Only)",
  friends: "Friends",
  public: "Public",
  crew: "Crew",
};

export const HANDICAP_MODE_LABELS: Readonly<Record<HandicapModeLabel, string>> = {
  improvement: "Baseline Improvement",
  raw: "Total Score",
};

export const ALLOW_MESSAGES_FROM_LABELS: Readonly<Record<AllowMessagesFromLabel, string>> = {
  chasers: "Chasers",
  friends: "Friends",
  everyone: "Everyone",
  none: "None",
};

export const ACCOUNT_POST_VISIBILITY_LABELS: Readonly<Record<"friends" | "public" | "private", string>> = {
  friends: "Friends",
  public: "Public",
  private: "Private",
};

export const FOLLOW_REQUEST_STATUS_LABELS: Readonly<Record<FollowRequestStatusLabel, string>> = {
  pending: "Pending",
  accepted: "Chasing",
  rejected: "Declined",
};

export const APPEAL_TARGET_TYPE_LABELS: Readonly<
  Record<"post" | "clip" | "story" | "comment" | "message" | "user", string>
> = {
  post: "Post",
  clip: "Clip",
  story: "Story",
  comment: "Comment",
  message: "Message",
  user: "Account",
};

function createPhase6Formatter(
  labels: Readonly<Record<string, string>>,
  aliases?: Readonly<Record<string, string>>
): (value: string) => string {
  const map = new Map<string, string>([
    ...Object.entries(labels),
    ...Object.entries(aliases ?? {}),
  ]);
  return (value: string): string => {
    const trimmed = value.trim();
    return (
      map.get(trimmed) ??
      map.get(trimmed.toLowerCase()) ??
      trimmed.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    );
  };
}

export const formatReportPriorityTier = createPhase6Formatter(REPORT_PRIORITY_TIER_LABELS);
export const formatModerationStatus = createPhase6Formatter(MODERATION_STATUS_LABELS);
export const formatAppealDecision = createPhase6Formatter(APPEAL_DECISION_LABELS);
export const formatCrewSprintDivision = createPhase6Formatter(CREW_SPRINT_DIVISION_LABELS, {
  Open: "Open Division",
  Bronze: "Bronze Division",
  Silver: "Silver Division",
  Gold: "Gold Division",
});
export const formatBattleVerificationTier = createPhase6Formatter(
  BATTLE_VERIFICATION_TIER_LABELS
);
export const formatMessageRequestStatus = createPhase6Formatter(MESSAGE_REQUEST_STATUS_LABELS, {
  accepted_muted: "Accepted (Muted)",
  pending_muted: "Message Request (Muted)",
});
export const formatLeaderboardScope = createPhase6Formatter(LEADERBOARD_SCOPE_LABELS);
export const formatBattleCategory = createPhase6Formatter(BATTLE_CATEGORY_LABELS, {
  walking: "Steps",
});
export const formatBattleVisibility = createPhase6Formatter(BATTLE_VISIBILITY_LABELS);
export const formatHandicapMode = createPhase6Formatter(HANDICAP_MODE_LABELS);
export const formatAllowMessagesFrom = createPhase6Formatter(ALLOW_MESSAGES_FROM_LABELS);
export const formatAccountPostVisibility = createPhase6Formatter(ACCOUNT_POST_VISIBILITY_LABELS);
export const formatFollowRequestStatus = createPhase6Formatter(FOLLOW_REQUEST_STATUS_LABELS, {
  none: "Chase",
});
export const formatAppealTargetType = createPhase6Formatter(APPEAL_TARGET_TYPE_LABELS);
