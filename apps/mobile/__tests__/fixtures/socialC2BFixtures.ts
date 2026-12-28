import type {
  BattleStandings,
  ChallengeInvite,
  ChallengeItemV2,
  CrewItem,
  CrewSprint,
  MyModerationStatusResponse,
  SocialUserProfile,
  UserShowcaseResponse,
} from "@/src/lib/api";

export const SAMPLE_BATTLES: ChallengeItemV2[] = [
  {
    id: "bat-1",
    title: "7-Day Hydration Rhythm",
    category: "hydration",
    challenge_type: "friend_battle_7d",
    visibility: "private",
    handicap_mode: "improvement",
    is_template: false,
    invite_code: "BAT-HYD99",
    participants: [{ user_id: "u-1", score: 112 }],
  },
];

export const SAMPLE_BATTLE_INVITES: ChallengeInvite[] = [
  {
    id: "inv-1",
    challenge_id: "bat-2",
    challenge_title: "Morning Steps Circle",
    category: "steps",
    visibility: "friends",
    handicap_mode: "improvement",
    invite_code: "BAT-STEP7",
    inviter_user_id: "u-2",
    inviter_name: "Coach Meera",
    status: "pending",
    created_at: "2026-12-27T08:00:00Z",
    responded_at: null,
  },
];

export const SAMPLE_STANDINGS: BattleStandings = {
  challenge_id: "bat-1",
  title: "7-Day Hydration Rhythm",
  category: "hydration",
  visibility: "private",
  handicap_mode: "improvement",
  is_active: true,
  start_date: "2026-12-21",
  end_date: "2026-12-28",
  entries: [
    {
      rank: 1,
      user_id: "u-1",
      display_name: "Aarav Patel",
      username: "aarav",
      baseline_value: 1500,
      current_value: 2250,
      improvement_delta: 750,
      improvement_pct: 50,
      handicap_score: 150,
      score: 150,
      verification_tier: "camera_verified",
    },
  ],
};

export const SAMPLE_CREWS: CrewItem[] = [
  {
    id: "crew-cal",
    name: "Calisthenics Founders",
    category: "calisthenics",
    description: "Bodyweight skills, mobility, and respectful progression.",
    invite_code: "CALI-2026",
    is_official: true,
    member_count: 148,
    joined: false,
    active_sprint: {
      id: "spr-1",
      title: "Week 52 Sprint",
      division: "Silver",
      start_date: "2026-12-22",
      end_date: "2026-12-28",
    },
  },
];

export const SAMPLE_SPRINT: CrewSprint = {
  sprint_id: "spr-1",
  community_id: "crew-cal",
  title: "Calisthenics Founders Week 52 Sprint",
  goal_type: "healthy_days",
  target_score: 100,
  start_date: "2026-12-22",
  end_date: "2026-12-28",
  division: "Silver",
  divisions: ["Open", "Bronze", "Silver", "Gold"],
  team_points: 68.5,
  team_healthy_days: 14,
  entries: [
    {
      rank: 1,
      user_id: "u-2",
      display_name: "Coach Meera",
      username: "meera",
      points: 38.5,
      healthy_days: 6,
    },
  ],
};

export const SAMPLE_SOCIAL_PROFILE: SocialUserProfile = {
  user_id: "u-1",
  display_name: "Aarav Patel",
  username: "aarav",
  bio: "Consistent calisthenics & hydration.",
  location_city: "Bengaluru",
  fitness_interests: ["calisthenics"],
  profile_theme: "vital_lime",
  is_private_account: false,
  chasers_count: 12,
  chasing_count: 9,
  is_chasing: false,
  is_coach: true,
  level: 6,
  rank_title: "Builder",
  total_xp: 840,
  achievements: [
    { code: "rhythm_7", name: "7-Day Rhythm", description: "Steady week", category: "consistency" },
  ],
  personal_records: [{ exercise_name: "Pull-Up", value: 18, record_type: "max_weight" }],
  posts: [],
};

export const SAMPLE_SHOWCASE: UserShowcaseResponse = {
  ...SAMPLE_SOCIAL_PROFILE,
  deep_link: "vital://social/u/aarav",
  is_verified_coach: true,
  highlights: ["rhythm_7"],
  milestone_posts: [
    {
      id: "m-1",
      post_type: "milestone",
      caption: "First strict ring muscle-up progression.",
      visibility: "friends",
      achievement_card: { title: "Skill Milestone", metric: "Week 8" },
      created_at: "2026-12-27T07:00:00Z",
    },
  ],
  stats: { workouts_completed: 24, prs_count: 3, chasers_count: 12, chasing_count: 9 },
  privacy_notice: "Body weight, waist measurements, and personal nutrition calories are private by default.",
};

export const SAMPLE_MOD_STATUS: MyModerationStatusResponse = {
  submitted_reports: [
    {
      id: "rep-1",
      target_type: "post",
      target_id: "p-9",
      status: "in_review",
      priority_tier: "urgent_24h",
      sla_due_at: "2026-12-28T10:00:00Z",
      created_at: "2026-12-27T10:00:00Z",
    },
  ],
  moderated_posts: [{ id: "p-hidden-1", post_type: "flex", created_at: "2026-12-27T09:00:00Z" }],
  appeals: [
    {
      id: "app-1",
      report_id: "rep-1",
      target_type: "post",
      target_id: "p-hidden-1",
      status: "pending",
      resolution_note: null,
      sla_due_at: "2027-01-11T10:00:00Z",
      created_at: "2026-12-27T11:00:00Z",
    },
  ],
  grievance_officer: {
    name: "Ananya Rao (Grievance Officer)",
    email: "grievance@vital.in",
    address: "Bengaluru, KA, India",
    sla_policy: "India IT Rules 2021: 1h/2h/24h/15d SLAs",
    tele_manas_helpline: "Tele-MANAS 24/7 Helpline: 14416",
  },
};
