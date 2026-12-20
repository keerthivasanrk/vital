import Constants from "expo-constants";
import { NativeModules } from "react-native";

function detectDefaultApiBase(): string {
  const envUrl =
    process.env.EXPO_PUBLIC_API_BASE_URL ?? process.env.EXPO_PUBLIC_VITAL_API_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, "");
  }

  // Derive dev bundler host dynamically from Expo runtime (never hardcode LAN IPs)
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(":")[0];
    if (host) {
      return `http://${host}:8000/api/v1`;
    }
  }

  const scriptURL: string | undefined = NativeModules?.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/^https?:\/\/([^/:]+)(?::\d+)?/);
    if (match && match[1]) {
      return `http://${match[1]}:8000/api/v1`;
    }
  }

  return "http://localhost:8000/api/v1";
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user_id: string;
  role: string;
}

export interface UserMe {
  id: string;
  email: string | null;
  phone: string | null;
  display_name: string;
  username: string | null;
  bio: string | null;
  fitness_interests: string[];
  highlighted_achievements: string[];
  profile_theme: string;
  height_cm: number | null;
  biological_sex: string | null;
  location_city: string | null;
  onboarding_completed: boolean;
}

export interface HealthOverview {
  formula_version: string;
  latest_measurement: {
    weight_kg: number;
    height_cm: number;
    waist_cm: number | null;
    activity_level: string;
  } | null;
  latest_metrics: {
    bmi: number;
    bmi_category: string;
    waist_to_height_ratio: number | null;
    bmr_kcal: number;
    bmr_equation: string;
    tdee_kcal: number;
    safety_notes: string[];
  } | null;
  active_goal: {
    id: string;
    primary_objective: string;
    secondary_objectives: string[];
    experience_level: string;
  } | null;
  active_targets: {
    calorie_target_kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fibre_g: number;
    hydration_ml: number;
    daily_steps_target: number;
  } | null;
}

export interface ScheduleItem {
  id: string;
  scheduled_time: string;
  activity_type: string;
  title: string;
  status: string;
}

export interface MicronutrientDetail {
  key: string;
  label: string;
  category: "vitamins" | "minerals";
  consumed: number;
  target: number;
  remaining: number;
  unit: string;
  source: string;
  confidence: string;
}

export interface NutritionSummary {
  date: string;
  meal_count: number;
  consumed: { calories: number; protein_g: number; carbs_g: number; fat_g: number; fibre_g: number };
  targets: { calories: number; protein_g: number; carbs_g: number; fat_g: number; fibre_g: number };
  remaining: { calories: number; protein_g: number; carbs_g: number; fat_g: number };
  meal_breakdown?: Record<string, Array<{ id: string; total_calories: number; total_protein_g: number; input_method: string; logged_at: string }>>;
  micronutrients_detail?: MicronutrientDetail[];
  single_day_disclaimer?: string;
  meals: Array<{ id: string; meal_type: string; total_calories: number; total_protein_g: number }>;
}

export interface HydrationToday {
  date: string;
  target_ml: number;
  logged_ml: number;
  remaining_ml: number;
  basis: string;
  measurement_disclaimer: string;
  timeline: Array<{
    id: string;
    amount_ml: number;
    evidence_id: string | null;
    verification_label: string;
    recorded_at: string;
  }>;
}

export interface FoodItem {
  id: string;
  canonical_name: string;
  category: string;
  default_serving_g: number;
  calories_per_100g: number;
  protein_g_per_100g: number;
  carbs_g_per_100g?: number;
  fat_g_per_100g?: number;
}

export interface FeedPost {
  id: string;
  user_id: string;
  author_name: string;
  author_username?: string | null;
  post_type: string;
  caption: string;
  visibility: string;
  achievement_card?: { title?: string; metric?: string; template?: string } | null;
  clip_metadata?: { duration_sec?: number; category?: string; title?: string } | null;
  reactions_count: number;
  comments_count: number;
  user_reaction?: string | null;
  is_saved?: boolean;
  created_at: string;
}

export interface SocialUserProfile {
  user_id: string;
  display_name: string;
  username: string | null;
  bio: string | null;
  location_city: string | null;
  fitness_interests: string[];
  profile_theme: string;
  is_private_account: boolean;
  chasers_count: number;
  chasing_count: number;
  is_chasing: boolean;
  level: number;
  rank_title: string;
  total_xp: number;
  achievements: Array<{ code: string; name: string; description: string; category: string }>;
  personal_records: Array<{ exercise_name: string; value: number; record_type: string }>;
  posts: Array<{
    id: string;
    post_type: string;
    caption: string;
    visibility: string;
    achievement_card?: { title?: string; metric?: string } | null;
    created_at: string;
  }>;
}

export interface InboxConversation {
  id: string;
  title: string;
  is_group: boolean;
  status: string;
  last_message: string | null;
  last_message_type: string | null;
  updated_at: string;
}

export interface InboxMessage {
  id: string;
  sender_user_id: string;
  sender_name: string;
  message_type: string;
  content: string;
  attachment?: Record<string, unknown> | null;
  created_at: string;
}

export interface CoachPendingAction {
  action_id: string;
  action_type: string;
  title: string;
  summary: string;
  requires_confirmation: boolean;
  payload: Record<string, unknown>;
}

export class VitalClient {
  private baseUrl: string = detectDefaultApiBase();
  private token: string | null = null;

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setBaseUrl(url: string) {
    if (url.trim()) {
      this.baseUrl = url.trim().replace(/\/+$/, "");
    }
  }

  setToken(token: string | null) {
    this.token = token;
  }

  async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      let detail = await res.text();
      try {
        const parsed = JSON.parse(detail);
        if (parsed?.detail) detail = String(parsed.detail);
      } catch {
        // preserve raw text
      }
      throw new Error(detail || `HTTP ${res.status}`);
    }
    if (res.status === 204) {
      return undefined as T;
    }
    return (await res.json()) as T;
  }

  // Auth & Account Centre
  register(payload: {
    email: string;
    password: string;
    display_name: string;
    date_of_birth: string;
    country?: string;
    dpdp_health_consent?: boolean;
  }) {
    return this.request<TokenPair>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ country: "IN", ...payload }),
    });
  }

  getConsents() {
    return this.request<
      Array<{
        consent_type: string;
        policy_version: string;
        granted: boolean;
        granted_at?: string | null;
        revoked_at?: string | null;
      }>
    >("/users/me/consents");
  }

  updateConsent(consent_type: string, granted: boolean) {
    return this.request<{ consent_type: string; policy_version: string; granted: boolean }>(
      "/users/me/consents",
      {
        method: "PUT",
        body: JSON.stringify({ consent_type, granted }),
      }
    );
  }

  login(payload: { email: string; password: string }) {
    return this.request<TokenPair>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  refreshToken(refresh_token: string) {
    return this.request<TokenPair>("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token }),
    });
  }

  logout(refresh_token: string) {
    return this.request<void>("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refresh_token }),
    });
  }

  getMe() {
    return this.request<UserMe>("/users/me");
  }

  updateProfile(payload: Partial<UserMe>) {
    return this.request("/users/me", { method: "PUT", body: JSON.stringify(payload) });
  }

  submitOnboardingStage(stage: number, data: Record<string, unknown>) {
    return this.request("/users/me/onboarding/stage", {
      method: "POST",
      body: JSON.stringify({ stage, data }),
    });
  }

  getAccountCentre() {
    return this.request<{
      account: { user_id: string; email: string | null; phone: string | null; username: string | null; display_name: string };
      settings: {
        default_post_visibility: string;
        allow_friend_requests: boolean;
        show_on_leaderboards: boolean;
        units_system: string;
        is_private_account: boolean;
        allow_messages_from: string;
        theme_preference: "system" | "dark" | "light";
        two_factor_enabled: boolean;
        reduced_motion: boolean;
      };
      security: { active_sessions_count: number; sessions: Array<{ id: string; created_at: string; expires_at: string }> };
      consents: Array<{ consent_type: string; policy_version: string; granted: boolean }>;
    }>("/users/me/account-centre");
  }

  updateSettings(payload: Record<string, unknown>) {
    return this.request("/users/me/settings", { method: "PUT", body: JSON.stringify(payload) });
  }

  changePassword(current_password: string, new_password: string) {
    return this.request("/users/me/change-password", {
      method: "POST",
      body: JSON.stringify({ current_password, new_password }),
    });
  }

  logoutAllSessions() {
    return this.request<{ revoked_sessions: number }>("/users/me/logout-all", { method: "POST" });
  }

  // Health & Scientific Registry
  createGoal(payload: {
    primary_objective: string;
    secondary_objectives: string[];
    experience_level?: "beginner" | "intermediate" | "advanced";
    goal_weight_kg?: number;
  }) {
    return this.request("/goals", { method: "POST", body: JSON.stringify(payload) });
  }

  recordMeasurement(payload: {
    weight_kg: number;
    height_cm?: number;
    waist_cm?: number;
    activity_level: string;
  }) {
    return this.request("/health/measurements", { method: "POST", body: JSON.stringify(payload) });
  }

  getHealthOverview() {
    return this.request<HealthOverview>("/health/overview");
  }

  customizeTargets(payload: Record<string, number>) {
    return this.request<{ calorie_target_kcal: number; safety_adjustments: string[] }>(
      "/health/targets/custom",
      { method: "PUT", body: JSON.stringify(payload) }
    );
  }

  getScientificReferences() {
    return this.request<{
      references: Array<{ id: string; source: string; url: string; publication_year: number; mapped_rule: string }>;
    }>("/health/scientific-references");
  }

  // Planner & Workouts
  getDailySchedule() {
    return this.request<{ items: ScheduleItem[] }>("/planner/today");
  }

  rescheduleItem(scheduleItemId: string, action: "shorter_session" | "recovery_day" | "reschedule") {
    return this.request("/planner/reschedule", {
      method: "POST",
      body: JSON.stringify({ schedule_item_id: scheduleItemId, action }),
    });
  }

  getExercises(category?: string) {
    const qs = category ? `?category=${encodeURIComponent(category)}` : "";
    return this.request<
      Array<{
        id: string;
        name: string;
        category: string;
        muscle_groups: string[];
        difficulty: string;
        equipment: string[];
        suggested_sets: number;
        suggested_reps: string;
        rest_seconds: number;
        alternatives: string[];
        progression_chain: string | null;
      }>
    >(`/workouts/exercises${qs}`);
  }

  generateWorkout(payload: {
    training_style?: string;
    weekly_days?: number;
    session_minutes?: number;
    calisthenics_baseline?: Record<string, number>;
  }) {
    return this.request("/workouts/generate", { method: "POST", body: JSON.stringify(payload) });
  }

  getTodayWorkout() {
    return this.request<{
      session: {
        id: string;
        title: string;
        training_style: string;
        status: string;
        planned_exercises: Array<{ name: string; sets: number; reps: string; rest_seconds?: number; alternatives?: string[] }>;
      } | null;
    }>("/workouts/today");
  }

  updateWorkoutSession(
    sessionId: string,
    payload: {
      status?: string;
      switch_to_home?: boolean;
      planned_exercises?: Array<Record<string, unknown>>;
      sets?: Array<{ exercise_name: string; set_number: number; reps: number; weight_kg: number }>;
    }
  ) {
    return this.request(`/workouts/sessions/${sessionId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  getPersonalRecords() {
    return this.request<Array<{ id: string; exercise_name: string; value: number; record_type: string }>>(
      "/workouts/personal-records"
    );
  }

  // Nutrition & Hydration
  searchFoods(q: string) {
    return this.request<{ items: FoodItem[] }>(`/nutrition/foods/search?q=${encodeURIComponent(q)}`);
  }

  recognizeFood(payload: {
    evidence_id?: string;
    detected_hints?: string[];
    bowl_mode?: "basic" | "intermediate" | "advanced";
    utensil_preset?: "small_katori" | "medium_bowl" | "large_bowl";
    cooking_richness?: "home_light" | "standard" | "restaurant_rich";
  }) {
    return this.request<{
      candidates: Array<{
        food_id: string;
        canonical_name: string;
        estimated_quantity_g: number;
        confidence_low_g: number;
        confidence_high_g: number;
        calories: number;
        protein_g: number;
        carbs_g: number;
        fat_g: number;
        detected_label: string;
      }>;
    }>("/nutrition/food-recognition", { method: "POST", body: JSON.stringify(payload) });
  }

  logMeal(payload: {
    meal_type: "breakfast" | "lunch" | "snack" | "dinner" | "other";
    input_method: "camera" | "text" | "recipe";
    evidence_id?: string;
    cooking_richness?: "home_light" | "standard" | "restaurant_rich";
    items: Array<{ food_id?: string; display_name: string; quantity_g: number; detected_label?: string }>;
  }) {
    return this.request("/nutrition/meals", { method: "POST", body: JSON.stringify(payload) });
  }

  getNutritionSummary() {
    return this.request<NutritionSummary>("/nutrition/daily-summary");
  }

  getNutritionHistory(days = 7) {
    return this.request<{ days: number; history: Array<{ date: string; calories: number; protein_g: number }> }>(
      `/nutrition/history?days=${days}`
    );
  }

  getRecipes() {
    return this.request<{ items: Array<{ id: string; name: string; servings: number; nutrition_summary: Record<string, unknown> }> }>(
      "/nutrition/recipes"
    );
  }

  createRecipe(payload: {
    name: string;
    servings: number;
    cooking_richness?: "home_light" | "standard" | "restaurant_rich";
    ingredients: Array<{ food_id: string; weight_g: number; is_raw_weight?: boolean }>;
  }) {
    return this.request("/nutrition/recipes", { method: "POST", body: JSON.stringify(payload) });
  }

  getMealRecommendations() {
    return this.request<{
      remaining_protein_g: number;
      remaining_calories: number;
      suggestions: Array<{ title: string; protein_g: number; calories: number; prep_minutes: number }>;
    }>("/nutrition/recommendations");
  }

  getHydrationToday(hotClimate = false) {
    return this.request<HydrationToday>(`/nutrition/hydration/today?hot_climate=${hotClimate}`);
  }

  logHydration(amount_ml: number, evidence_id?: string) {
    return this.request("/nutrition/hydration/log", {
      method: "POST",
      body: JSON.stringify({ amount_ml, evidence_id }),
    });
  }

  // Verification
  startCaptureSession(activityType: string) {
    return this.request<{ session_id: string; nonce: string; activity_type: string }>(
      "/verification/session",
      {
        method: "POST",
        body: JSON.stringify({ activity_type: activityType, device_integrity_ok: true }),
      }
    );
  }

  submitLiveEvidence(payload: { session_id: string; nonce: string; image_base64: string }) {
    return this.request<{
      evidence_id: string;
      status: string;
      ai_confidence: number;
      reason: string;
    }>("/verification/submit", {
      method: "POST",
      body: JSON.stringify({ ...payload, capture_source: "in_app_camera", sensor_metadata: {} }),
    });
  }

  // Gamification
  getGamificationProfile() {
    return this.request<{
      total_xp: number;
      level: number;
      title: string;
      streaks: Array<{ category: string; current_count: number; recovery_grace_days_remaining: number }>;
      achievements_unlocked: number;
    }>("/gamification/profile");
  }

  awardActivity(activityCode: string, sourceEventKey: string, evidenceId?: string) {
    return this.request("/gamification/award-activity", {
      method: "POST",
      body: JSON.stringify({
        activity_code: activityCode,
        source_event_key: sourceEventKey,
        evidence_id: evidenceId,
      }),
    });
  }

  getChallenges() {
    return this.request<
      Array<{
        id: string;
        title: string;
        category: string;
        challenge_type: string;
        participants: Array<{ user_id: string; score: number }>;
      }>
    >("/gamification/challenges");
  }

  createChallenge(title: string) {
    return this.request("/gamification/challenges", {
      method: "POST",
      body: JSON.stringify({ title, category: "consistency" }),
    });
  }

  joinChallenge(id: string) {
    return this.request(`/gamification/challenges/${id}/join`, { method: "POST" });
  }

  getLeaderboard(category = "consistency") {
    return this.request<{
      entries: Array<{ rank: number; display_name: string; level: number; score: number }>;
    }>(`/gamification/leaderboards?category=${encodeURIComponent(category)}`);
  }

  getAchievements() {
    return this.request<Array<{ id: string; code: string; name: string; description: string; xp_bonus: number; unlocked: boolean }>>(
      "/gamification/achievements"
    );
  }

  // Pulse, Social & Inbox
  getFeed(tab: "for_you" | "following" | "clips" = "for_you") {
    return this.request<{ items: FeedPost[]; tab: string }>(`/social/feed?tab=${tab}`);
  }

  getStories() {
    return this.request<Array<{ id: string; user_id: string; author_name: string; title: string; card_payload: Record<string, unknown> }>>(
      "/social/stories"
    );
  }

  createStory(title: string, visibility: "friends" | "public" | "private" = "friends") {
    return this.request("/social/stories", {
      method: "POST",
      body: JSON.stringify({ title, visibility }),
    });
  }

  createPost(payload: {
    post_type: "flex" | "workout" | "meal" | "milestone" | "clip";
    caption: string;
    visibility: "friends" | "public" | "private";
    achievement_card?: { title: string; metric: string; template?: string };
    clip_metadata?: { duration_sec: number; category: string; title: string };
  }) {
    return this.request("/social/posts", { method: "POST", body: JSON.stringify(payload) });
  }

  reactToPost(postId: string, reactionType = "fire") {
    return this.request(`/social/posts/${postId}/reaction`, {
      method: "POST",
      body: JSON.stringify({ reaction_type: reactionType }),
    });
  }

  toggleSavePost(postId: string) {
    return this.request<{ post_id: string; saved: boolean }>(`/social/posts/${postId}/save`, {
      method: "POST",
    });
  }

  getPostComments(postId: string) {
    return this.request<{ items: Array<{ id: string; author_name: string; content: string; created_at: string }> }>(
      `/social/posts/${postId}/comments`
    );
  }

  addPostComment(postId: string, content: string) {
    return this.request(`/social/posts/${postId}/comment`, {
      method: "POST",
      body: JSON.stringify({ content }),
    });
  }

  reportContent(target_type: "post" | "comment" | "user", target_id: string, reason: string) {
    return this.request("/social/reports", {
      method: "POST",
      body: JSON.stringify({ target_type, target_id, reason }),
    });
  }

  discoverUsers(q = "") {
    return this.request<{
      items: Array<{ user_id: string; display_name: string; username: string | null; bio: string | null; level: number; rank_title: string; is_chasing: boolean }>;
    }>(`/social/users/discover?q=${encodeURIComponent(q)}`);
  }

  getSocialProfile(userId: string) {
    return this.request<SocialUserProfile>(`/social/users/${userId}/profile`);
  }

  getChasers(userId: string) {
    return this.request<{ items: Array<{ user_id: string; display_name: string; username: string | null; level: number; is_chasing: boolean }> }>(
      `/social/users/${userId}/chasers`
    );
  }

  getChasing(userId: string) {
    return this.request<{ items: Array<{ user_id: string; display_name: string; username: string | null; level: number; is_chasing: boolean }> }>(
      `/social/users/${userId}/chasing`
    );
  }

  followUser(targetUserId: string) {
    return this.request(`/social/follow/${targetUserId}`, { method: "POST" });
  }

  unfollowUser(targetUserId: string) {
    return this.request(`/social/follow/${targetUserId}`, { method: "DELETE" });
  }

  blockUser(targetUserId: string) {
    return this.request(`/social/blocks/${targetUserId}`, { method: "POST" });
  }

  getCommunities() {
    return this.request<Array<{ id: string; name: string; category: string; description: string }>>(
      "/social/communities"
    );
  }

  joinCommunity(id: string) {
    return this.request(`/social/communities/${id}/join`, { method: "POST" });
  }

  getConversations() {
    return this.request<{ items: InboxConversation[] }>("/social/inbox/conversations");
  }

  startConversation(participant_user_ids: string[], title?: string) {
    return this.request<{ id: string; is_group: boolean; title: string | null }>(
      "/social/inbox/conversations",
      { method: "POST", body: JSON.stringify({ participant_user_ids, title }) }
    );
  }

  getMessages(convId: string) {
    return this.request<{ items: InboxMessage[] }>(`/social/inbox/conversations/${convId}/messages`);
  }

  sendMessage(
    convId: string,
    payload: {
      message_type?: "text" | "shared_workout" | "shared_meal" | "shared_post" | "shared_challenge" | "shared_achievement";
      content: string;
      attachment?: Record<string, unknown>;
    }
  ) {
    return this.request(`/social/inbox/conversations/${convId}/messages`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // VITA AI Coach
  askCoach(message: string) {
    return this.request<{
      session_id: string;
      reply: string;
      grounded_context: Record<string, unknown>;
      pending_action: CoachPendingAction | null;
    }>("/coach/message", {
      method: "POST",
      body: JSON.stringify({ message }),
    });
  }

  executeCoachAction(action_type: string, payload: Record<string, unknown>) {
    return this.request<{ executed: boolean; action_type: string; result: Record<string, unknown> }>(
      "/coach/actions/execute",
      { method: "POST", body: JSON.stringify({ action_type, payload }) }
    );
  }

  getCoachMemories() {
    return this.request<{ items: Array<{ id: string; memory_key: string; memory_value: string }> }>(
      "/coach/memories"
    );
  }

  deleteCoachMemory(id: string) {
    return this.request<void>(`/coach/memories/${id}`, { method: "DELETE" });
  }

  // Platform: Notifications, Subscriptions, DPDP
  getNotifications() {
    return this.request<Array<{ id: string; category: string; title: string; body: string; is_read: boolean; delivered_at: string }>>(
      "/notifications"
    );
  }

  getSubscription() {
    return this.request<{ plan_code: string; price_inr: number; status: string }>("/subscriptions/me");
  }

  getPlans() {
    return this.request<{ plans: Record<string, { name: string; price_inr: number; billing_period: string }> }>(
      "/subscriptions/plans"
    );
  }

  exportMyData() {
    return this.request<{
      export_job_id: string;
      status: string;
      data?: {
        user?: { id: string; email: string | null; phone: string | null; created_at: string };
        profile?: { display_name: string | null; country: string | null; height_cm: number | null };
        measurements_count: number;
        meals_count: number;
        workouts_count: number;
        xp_transactions_count: number;
      };
    }>("/privacy/export", {
      method: "POST",
    });
  }

  deleteMyAccount() {
    return this.request<{ deletion_job_id: string; status: string }>("/privacy/account", {
      method: "DELETE",
    });
  }
}

export const vitalClient = new VitalClient();
