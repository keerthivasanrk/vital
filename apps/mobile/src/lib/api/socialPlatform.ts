import { createGamificationPhase7Methods } from "@/src/lib/api/gamificationPhase7";
import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import { createNotificationsPhase7Methods } from "@/src/lib/api/notificationsPhase7";
import type { NotificationItemV2 } from "@/src/lib/api/notificationsPhase7Types";
import { createSocialPlatformPhase5Methods } from "@/src/lib/api/socialPlatformPhase5";
import { createSocialPlatformPhase6Methods } from "@/src/lib/api/socialPlatformPhase6";
import type {
  ChallengeItemV2,
  CreateBattleInput,
  FeatureFlagsResponse,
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
      return transport.request<ChallengeItemV2[]>("/gamification/challenges");
    },

    createChallenge(title: string, options?: Omit<CreateBattleInput, "title">) {
      const payload = options
        ? {
            title,
            category: options.category ?? "consistency",
            visibility: options.visibility ?? "private",
            handicap_mode: options.handicap_mode ?? "improvement",
            duration_days: options.duration_days ?? 7,
            ...(options.invitee_user_ids && options.invitee_user_ids.length > 0
              ? { invitee_user_ids: options.invitee_user_ids }
              : {}),
          }
        : { title, category: "consistency" };
      return transport.request<ChallengeItemV2>("/gamification/challenges", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    joinChallenge(id: string) {
      return transport.request(`/gamification/challenges/${id}/join`, { method: "POST" });
    },

    async getAchievements() {
      type LegacyAch = { id: string; code: string; name: string; description: string; xp_bonus: number; unlocked: boolean };
      const res = await transport.request<LegacyAch[] | { items: LegacyAch[] }>("/gamification/achievements");
      return Array.isArray(res) ? res : (res?.items ?? []);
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
      return transport.request<{
        items: { id: string; user_id?: string; author_name: string; content: string; created_at: string }[];
      }>(`/social/posts/${postId}/comments`);
    },

    addPostComment(postId: string, content: string) {
      return transport.request(`/social/posts/${postId}/comment`, {
        method: "POST",
        body: JSON.stringify({ content }),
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
      return transport.request<{ target_user_id: string; chasing: boolean; status: string }>(
        `/social/follow/${targetUserId}`,
        { method: "POST" }
      );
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

    ...createSocialPlatformPhase5Methods(transport),
    ...createSocialPlatformPhase6Methods(transport),
    ...createGamificationPhase7Methods(transport),
    ...createNotificationsPhase7Methods(transport),

    getNotifications() {
      return transport.request<NotificationItemV2[]>("/notifications");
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
