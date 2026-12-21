import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  CoachPendingAction,
  FeatureFlagsResponse,
  FeedPost,
  InboxConversation,
  InboxMessage,
  SocialUserProfile,
} from "@/src/lib/api/types";

export function createSocialPlatformMethods(transport: VitalHttpTransport) {
  return {
    getGamificationProfile() {
      return transport.request<{
        total_xp: number;
        level: number;
        title: string;
        streaks: { category: string; current_count: number; recovery_grace_days_remaining: number }[];
        achievements_unlocked: number;
      }>("/gamification/profile");
    },

    awardActivity(activityCode: string, sourceEventKey: string, evidenceId?: string) {
      return transport.request("/gamification/award-activity", {
        method: "POST",
        body: JSON.stringify({
          activity_code: activityCode,
          source_event_key: sourceEventKey,
          evidence_id: evidenceId,
        }),
      });
    },

    getChallenges() {
      return transport.request<
        {
          id: string;
          title: string;
          category: string;
          challenge_type: string;
          participants: { user_id: string; score: number }[];
        }[]
      >("/gamification/challenges");
    },

    createChallenge(title: string) {
      return transport.request("/gamification/challenges", {
        method: "POST",
        body: JSON.stringify({ title, category: "consistency" }),
      });
    },

    joinChallenge(id: string) {
      return transport.request(`/gamification/challenges/${id}/join`, { method: "POST" });
    },

    getLeaderboard(category = "consistency") {
      return transport.request<{
        entries: { rank: number; display_name: string; level: number; score: number }[];
      }>(`/gamification/leaderboards?category=${encodeURIComponent(category)}`);
    },

    getAchievements() {
      return transport.request<{ id: string; code: string; name: string; description: string; xp_bonus: number; unlocked: boolean }[]>(
        "/gamification/achievements"
      );
    },

    getFeed(tab: "for_you" | "following" | "clips" = "for_you") {
      return transport.request<{ items: FeedPost[]; tab: string }>(`/social/feed?tab=${tab}`);
    },

    getStories() {
      return transport.request<{ id: string; user_id: string; author_name: string; title: string; card_payload: Record<string, unknown> }[]>(
        "/social/stories"
      );
    },

    createStory(title: string, visibility: "friends" | "public" | "private" = "friends") {
      return transport.request("/social/stories", {
        method: "POST",
        body: JSON.stringify({ title, visibility }),
      });
    },

    createPost(payload: {
      post_type: "flex" | "workout" | "meal" | "milestone" | "clip";
      caption: string;
      visibility: "friends" | "public" | "private";
      achievement_card?: { title: string; metric: string; template?: string };
      clip_metadata?: { duration_sec: number; category: string; title: string };
    }) {
      return transport.request("/social/posts", { method: "POST", body: JSON.stringify(payload) });
    },

    reactToPost(postId: string, reactionType = "fire") {
      return transport.request(`/social/posts/${postId}/reaction`, {
        method: "POST",
        body: JSON.stringify({ reaction_type: reactionType }),
      });
    },

    toggleSavePost(postId: string) {
      return transport.request<{ post_id: string; saved: boolean }>(`/social/posts/${postId}/save`, {
        method: "POST",
      });
    },

    getPostComments(postId: string) {
      return transport.request<{ items: { id: string; author_name: string; content: string; created_at: string }[] }>(
        `/social/posts/${postId}/comments`
      );
    },

    addPostComment(postId: string, content: string) {
      return transport.request(`/social/posts/${postId}/comment`, {
        method: "POST",
        body: JSON.stringify({ content }),
      });
    },

    reportContent(target_type: "post" | "comment" | "user", target_id: string, reason: string) {
      return transport.request("/social/reports", {
        method: "POST",
        body: JSON.stringify({ target_type, target_id, reason }),
      });
    },

    discoverUsers(q = "") {
      return transport.request<{
        items: { user_id: string; display_name: string; username: string | null; bio: string | null; level: number; rank_title: string; is_chasing: boolean }[];
      }>(`/social/users/discover?q=${encodeURIComponent(q)}`);
    },

    getSocialProfile(userId: string) {
      return transport.request<SocialUserProfile>(`/social/users/${userId}/profile`);
    },

    getChasers(userId: string) {
      return transport.request<{ items: { user_id: string; display_name: string; username: string | null; level: number; is_chasing: boolean }[] }>(
        `/social/users/${userId}/chasers`
      );
    },

    getChasing(userId: string) {
      return transport.request<{ items: { user_id: string; display_name: string; username: string | null; level: number; is_chasing: boolean }[] }>(
        `/social/users/${userId}/chasing`
      );
    },

    followUser(targetUserId: string) {
      return transport.request(`/social/follow/${targetUserId}`, { method: "POST" });
    },

    unfollowUser(targetUserId: string) {
      return transport.request(`/social/follow/${targetUserId}`, { method: "DELETE" });
    },

    blockUser(targetUserId: string) {
      return transport.request(`/social/blocks/${targetUserId}`, { method: "POST" });
    },

    getCommunities() {
      return transport.request<{ id: string; name: string; category: string; description: string }[]>(
        "/social/communities"
      );
    },

    joinCommunity(id: string) {
      return transport.request(`/social/communities/${id}/join`, { method: "POST" });
    },

    getConversations() {
      return transport.request<{ items: InboxConversation[] }>("/social/inbox/conversations");
    },

    startConversation(participant_user_ids: string[], title?: string) {
      return transport.request<{ id: string; is_group: boolean; title: string | null }>(
        "/social/inbox/conversations",
        { method: "POST", body: JSON.stringify({ participant_user_ids, title }) }
      );
    },

    getMessages(convId: string) {
      return transport.request<{ items: InboxMessage[] }>(`/social/inbox/conversations/${convId}/messages`);
    },

    sendMessage(
      convId: string,
      payload: {
        message_type?: "text" | "shared_workout" | "shared_meal" | "shared_post" | "shared_challenge" | "shared_achievement";
        content: string;
        attachment?: Record<string, unknown>;
      }
    ) {
      return transport.request(`/social/inbox/conversations/${convId}/messages`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    askCoach(message: string) {
      return transport.request<{
        session_id: string;
        reply: string;
        grounded_context: Record<string, unknown>;
        pending_action: CoachPendingAction | null;
      }>("/coach/message", {
        method: "POST",
        body: JSON.stringify({ message }),
      });
    },

    executeCoachAction(action_type: string, payload: Record<string, unknown>) {
      return transport.request<{ executed: boolean; action_type: string; result: Record<string, unknown> }>(
        "/coach/actions/execute",
        { method: "POST", body: JSON.stringify({ action_type, payload }) }
      );
    },

    getCoachMemories() {
      return transport.request<{ items: { id: string; memory_key: string; memory_value: string }[] }>(
        "/coach/memories"
      );
    },

    deleteCoachMemory(id: string) {
      return transport.request<void>(`/coach/memories/${id}`, { method: "DELETE" });
    },

    getNotifications() {
      return transport.request<{ id: string; category: string; title: string; body: string; is_read: boolean; delivered_at: string }[]>(
        "/notifications"
      );
    },

    getSubscription() {
      return transport.request<{ plan_code: string; price_inr: number; status: string }>("/subscriptions/me");
    },

    getPlans() {
      return transport.request<{ plans: Record<string, { name: string; price_inr: number; billing_period: string }> }>(
        "/subscriptions/plans"
      );
    },

    getFeatureFlags() {
      return transport.requestOpenApi<FeatureFlagsResponse>(
        transport.getOpenApiClient().GET("/api/v1/platform/feature-flags") as Promise<{
          data?: FeatureFlagsResponse;
          error?: unknown;
          response: Response;
        }>
      );
    },

    exportMyData() {
      return transport.request<{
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
    },

    deleteMyAccount() {
      return transport.request<{ deletion_job_id: string; status: string }>("/privacy/account", {
        method: "DELETE",
      });
    },
  };
}
