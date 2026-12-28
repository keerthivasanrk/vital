import type {
  CosmeticRewardType,
  FlexCardKind,
  FlexCardStyleKey,
  LeagueDivision,
  RankTitle,
  RhythmStatus,
  TrophyCategoryFilter,
  TrophyRarity,
  TrophyTier,
} from "@/src/lib/api/gamificationPhase7Types";
import type {
  NotificationCategory,
  NotificationSuppressReason,
  NotificationTone,
} from "@/src/lib/api/notificationsPhase7Types";

export const TROPHY_CATEGORY_LABELS: Readonly<Record<TrophyCategoryFilter, string>> = {
  all: "All",
  consistency: "Consistency",
  strength: "Strength",
  endurance: "Endurance",
  nutrition: "Nutrition",
  hydration: "Hydration",
  community: "Community",
  exploration: "Exploration",
};

export const TROPHY_TIER_LABELS: Readonly<Record<TrophyTier, string>> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
  platinum: "Platinum",
};

export const TROPHY_RARITY_LABELS: Readonly<Record<TrophyRarity, string>> = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

export const COSMETIC_REWARD_TYPE_LABELS: Readonly<Record<CosmeticRewardType, string>> = {
  frame: "Frame",
  orb_skin: "Orb Skin",
  flex_style: "Flex Style",
  theme: "Theme",
  badge: "Badge",
};

export const FLEX_CARD_KIND_LABELS: Readonly<Record<FlexCardKind, string>> = {
  rhythm_milestone: "Rhythm Milestone",
  rhythm: "Rhythm Milestone",
  pr: "Personal Best",
  level: "Rank & Level",
  league: "Weekly League",
  battle: "Fair Battle",
};

export const FLEX_CARD_STYLE_LABELS: Readonly<Record<FlexCardStyleKey, string>> = {
  aura_dark: "Aura Dark",
  aura_lime: "Aura Lime",
  flex_aura_prism: "Aura Prism",
};

export const FLEX_VERIFICATION_BADGE_LABELS: Readonly<Record<string, string>> = {
  T2_camera_attested: "Camera Verified",
  T2_camera_demo: "Demo Estimate",
  T1_sensor: "Sensor Verified",
  T0_self_report: "Self-Logged",
};

export const LEAGUE_DIVISION_LABELS: Readonly<Record<LeagueDivision, string>> = {
  Open: "Open",
  Pace: "Pace",
  Stride: "Stride",
  Peak: "Peak",
};

export const RHYTHM_STATUS_LABELS: Readonly<Record<RhythmStatus, string>> = {
  paused: "Rhythm paused",
  rest_day: "Planned Recovery Day",
  active: "Rhythm steady",
  ready: "Ready to begin",
};

export const NOTIFICATION_TONE_LABELS: Readonly<Record<NotificationTone, string>> = {
  gentle: "Gentle",
  direct: "Direct",
  quiet: "Quiet",
};

export const NOTIFICATION_CATEGORY_LABELS: Readonly<Record<NotificationCategory, string>> = {
  hydration: "Hydration",
  meals: "Meals",
  workouts: "Workouts",
  recovery: "Recovery",
  weigh_in: "Weekly Check-In",
  check_ins: "Daily Check-Ins",
  battles: "Battles",
  social: "Pulse & Chasers",
  coach_messages: "VITA & Coach",
  system: "System & Milestones",
  daily_drop: "Daily Drop",
};

export const NOTIFICATION_SUPPRESS_REASON_LABELS: Readonly<
  Record<NotificationSuppressReason, string>
> = {
  global_kill_switch: "Paused globally by admin",
  category_opted_out: "Turned off in preferences",
  quiet_hours_active: "Quiet hours active",
  ignored_category_backoff: "Paused after repeated dismissals",
  hydration_logged_recently: "Hydration logged recently",
  workout_completed_today: "Workout already completed today",
  daily_drop_already_claimed: "Daily Drop already earned today",
  daily_cap_reached: "Daily notification limit reached",
  smart_reminders_disabled: "Smart reminders paused",
  goal_reached: "Daily hydration target reached",
  recent_log_cooldown: "Cooldown active after recent log",
};

export const RANK_TITLE_LABELS: Readonly<Record<RankTitle, string>> = {
  Beginner: "Beginner",
  Mover: "Mover",
  Builder: "Builder",
  Athlete: "Athlete",
  Elite: "Elite",
  Legend: "Legend",
};

function createPhase7Formatter(
  labels: Readonly<Record<string, string>>,
  aliases?: Readonly<Record<string, string>>
): (value: string) => string {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(labels)) {
    map.set(k, v);
    map.set(k.toLowerCase(), v);
  }
  if (aliases) {
    for (const [k, v] of Object.entries(aliases)) {
      map.set(k, v);
      map.set(k.toLowerCase(), v);
    }
  }
  return (value: string): string => {
    const trimmed = value.trim();
    return (
      map.get(trimmed) ??
      map.get(trimmed.toLowerCase()) ??
      trimmed.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    );
  };
}

export const formatTrophyCategory = createPhase7Formatter(TROPHY_CATEGORY_LABELS);
export const formatTrophyTier = createPhase7Formatter(TROPHY_TIER_LABELS);
export const formatTrophyRarity = createPhase7Formatter(TROPHY_RARITY_LABELS);
export const formatCosmeticRewardType = createPhase7Formatter(COSMETIC_REWARD_TYPE_LABELS);
export const formatFlexCardKind = createPhase7Formatter(FLEX_CARD_KIND_LABELS);
export const formatFlexCardStyle = createPhase7Formatter(FLEX_CARD_STYLE_LABELS);
export const formatFlexVerificationBadge = createPhase7Formatter(FLEX_VERIFICATION_BADGE_LABELS);
export const formatLeagueDivision = createPhase7Formatter(LEAGUE_DIVISION_LABELS);
export const formatRhythmStatus = createPhase7Formatter(RHYTHM_STATUS_LABELS);
export const formatNotificationTone = createPhase7Formatter(NOTIFICATION_TONE_LABELS);
export const formatNotificationCategory = createPhase7Formatter(NOTIFICATION_CATEGORY_LABELS);
export const formatNotificationSuppressReason = createPhase7Formatter(
  NOTIFICATION_SUPPRESS_REASON_LABELS
);
export const formatRankTitle = createPhase7Formatter(RANK_TITLE_LABELS);
