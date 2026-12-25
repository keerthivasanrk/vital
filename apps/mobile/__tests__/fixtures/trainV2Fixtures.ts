import type {
  ExerciseDetailResponse,
  ExerciseListItem,
  PersonalRecordItem,
  RecoveryOverviewResponse,
  TodayWorkoutSessionItem,
  WearableSyncStatusResponse,
  WorkoutAnalyticsResponse,
  WorkoutSessionDetailResponse,
  WorkoutSessionSummaryItem,
} from "@/src/lib/api";

export function makeTodayWorkout(): TodayWorkoutSessionItem {
  return {
    id: "sess-1",
    plan_id: "plan-1",
    scheduled_date: "2026-12-25",
    title: "Gym — Upper Push",
    training_style: "gym",
    status: "scheduled",
    is_deload: false,
    readiness_adjusted: true,
    planned_exercises: [
      {
        exercise_id: "ex-bench",
        name: "Barbell Bench Press",
        sets: 3,
        reps: "8-12",
        rest_seconds: 90,
        alternatives: ["Dumbbell Bench Press"],
      },
      {
        exercise_id: "ex-pushup",
        name: "Standard Push-Up",
        sets: 3,
        reps: "10-15",
        rest_seconds: 60,
        alternatives: ["Incline Push-Up"],
        progression_chain: "pushups",
      },
    ],
  };
}

export function makeWeeklySessions(): readonly WorkoutSessionSummaryItem[] {
  return [
    {
      ...makeTodayWorkout(),
      plan_id: "plan-1",
      scheduled_date: "2026-12-25",
      is_deload: false,
      readiness_adjusted: true,
      session_notes: null,
      perceived_rpe: null,
      started_at: null,
      completed_at: null,
    },
    {
      id: "sess-2",
      plan_id: "plan-1",
      scheduled_date: "2026-12-27",
      title: "Calisthenics — Pull & Core",
      training_style: "calisthenics",
      status: "scheduled",
      is_deload: true,
      readiness_adjusted: false,
      session_notes: null,
      perceived_rpe: null,
      planned_exercises: [
        { exercise_id: "ex-pull", name: "Australian Body Row", sets: 2, reps: "8-12", rest_seconds: 75 },
      ],
      started_at: null,
      completed_at: null,
    },
  ];
}

export function makeRecoveryOverviewRecover(): RecoveryOverviewResponse {
  return {
    date: "2026-12-25",
    timezone: "Asia/Kolkata",
    sleep_summary: {
      days: 7, count: 1, avg_duration_hours: 5.5, aasm_min_hours: 7, aasm_max_hours: 9,
      within_target_count: 0, bedtime_spread_minutes: 0, consistency_label: "variable",
    },
    recent_sleep_logs: [],
    today_readiness: {
      id: "rd-1", checkin_date: "2026-12-25", score: 39, band: "recover",
      weights: { sleep: 0.45, soreness: 0.25, stress: 0.2, resting_hr_delta: 0.1 },
      inputs: { sleep_hours: 5.5, soreness_1_to_5: 4, stress_1_to_5: 4 },
      recommendation: "Prioritize lighter volume or express home movement today.",
      suggests_recovery_scale: true, source_ids: ["aasm-sleep-2015"], created_at: "2026-12-25T05:00:00Z",
    },
    recent_recovery_sessions: [],
    recovery_grace_days_remaining: 2,
    is_planned_recovery_day: false,
    protocol_catalog: {},
    source_ids: ["aasm-sleep-2015"],
  };
}

export function makeWorkoutAnalytics(): WorkoutAnalyticsResponse {
  const chains = [
    "pushups", "pullups", "dips", "squat_pistol",
    "hinge_bridge", "core_hold", "handstand", "planche_lever",
  ] as const;
  const trees: Record<string, WorkoutAnalyticsResponse["calisthenics_skill_trees"][string]> = {};
  for (const chain of chains) {
    trees[chain] = {
      chain,
      completed_count: chain === "pushups" ? 1 : 0,
      total_rungs: 2,
      rungs: [
        {
          exercise_id: `ex-${chain}-1`, name: `${chain} Rung 1`, progression_order: 1,
          difficulty: "beginner", suggested_reps: "8-12", unlocked: true,
          completed: chain === "pushups", best_reps: chain === "pushups" ? 12 : 0, best_hold_seconds: 0,
        },
        {
          exercise_id: `ex-${chain}-2`, name: `${chain} Rung 2`, progression_order: 2,
          difficulty: "intermediate", suggested_reps: "8-12", unlocked: chain === "pushups",
          completed: false, best_reps: 0, best_hold_seconds: 0,
        },
      ],
    };
  }
  return {
    days: 30,
    timezone: "Asia/Kolkata",
    acsm_volume_guidance: "10-20 sets/wk per primary muscle group",
    weekly_set_volume: {
      chest: {
        sets: 12, completed_sets: 12, recommended_min_sets: 10, recommended_max_sets: 20,
        recommended_range: "10-20 sets/wk", status: "optimal",
      },
    },
    estimated_1rms: {
      "Barbell Bench Press": {
        exercise_name: "Barbell Bench Press", estimated_1rm_kg: 101.3, weight_kg: 80, reps: 8, formula: "epley",
      },
    },
    consistency_calendar: ["2026-12-23", "2026-12-25"],
    calisthenics_skill_trees: trees,
    source_ids: ["acsm-rt-2026"],
  };
}

export function makePersonalRecords(): readonly PersonalRecordItem[] {
  return [
    { id: "pr-1", exercise_name: "Barbell Bench Press", record_type: "weight_kg", value: 80 },
    { id: "pr-2", exercise_name: "Barbell Bench Press", record_type: "estimated_1rm_kg", value: 101.3 },
    { id: "pr-3", exercise_name: "Standard Push-Up", record_type: "max_reps", value: 24 },
    { id: "pr-4", exercise_name: "Plank Hold", record_type: "hold_seconds", value: 75 },
    { id: "pr-5", exercise_name: "running", record_type: "fastest_pace_sec_per_km", value: 295 },
    { id: "pr-6", exercise_name: "running", record_type: "distance_km", value: 8.5 },
  ];
}

export function makeSessionDetail(): WorkoutSessionDetailResponse {
  return {
    ...makeTodayWorkout(),
    plan_id: "plan-1",
    scheduled_date: "2026-12-25",
    is_deload: false,
    readiness_adjusted: false,
    session_notes: null,
    perceived_rpe: null,
    started_at: null,
    completed_at: null,
    evidence_id: null,
    sets: [],
    previous_sets_by_exercise: {
      "Barbell Bench Press": [
        { set_number: 1, reps: 12, weight_kg: 80, duration_seconds: 0, rpe: 8, rir: 2, scheduled_date: "2026-12-22" },
      ],
    },
    progression_recommendations: [
      {
        exercise_id: "ex-bench",
        exercise_name: "Barbell Bench Press",
        recommendation_type: "increase_load",
        body_region: "upper",
        current_weight_kg: 80,
        increment_kg: 2.5,
        recommended_weight_kg: 82.5,
        target_top: 12,
        target_unit: "reps",
        sessions_evaluated: 2,
        reason: "ACSM 2-for-2 achieved; add +2.5 kg.",
        source_id: "acsm-progression-2009",
      },
    ],
  };
}

export function makeExerciseList(): ExerciseListItem[] {
  return [
    {
      id: "ex-push-1", name: "Incline Push-Up", category: "calisthenics",
      muscle_groups: ["chest", "triceps"], difficulty: "beginner", equipment: ["none"],
      suggested_sets: 3, suggested_reps: "8-12", rest_seconds: 60,
      alternatives: ["Wall Push-Up"], progression_chain: "pushups", progression_order: 1,
      setup_cues: ["Set hands shoulder-width"], common_mistakes: ["Sagging hips"],
      contraindications: ["Wrist pain"], pose_key: "push_plank",
    },
  ];
}

export function makeExerciseDetail(): ExerciseDetailResponse {
  return {
    ...makeExerciseList()[0],
    instructions: "Perform Incline Push-Up with straight torso and controlled lowering.",
    demonstration_url: null,
    restrictions: null,
    progression_siblings: [
      { id: "ex-push-0", name: "Wall Push-Up", difficulty: "beginner", progression_order: 0 },
      { id: "ex-push-1", name: "Incline Push-Up", difficulty: "beginner", progression_order: 1 },
      { id: "ex-push-2", name: "Standard Push-Up", difficulty: "beginner", progression_order: 2 },
    ],
    alternative_exercises: [
      { id: "ex-alt-1", name: "Knee Push-Up", category: "home", difficulty: "beginner", equipment: ["none"], pose_key: "push_plank" },
    ],
  };
}

export function makeWearableStatus(granted = false): WearableSyncStatusResponse {
  return {
    feature_enabled: true, consent_type: "sensor_health_sync",
    consent_granted: granted, synced_count: 0, recent_events: [],
  };
}
