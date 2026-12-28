import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  BattleStandings,
  ChallengeInvite,
  CrewItem,
  CrewSprint,
  GrievanceOfficerInfo,
  LeaderboardEntryV2,
  LeaderboardScope,
  ModerationAppealItem,
  MyModerationStatusResponse,
  ReportTargetType,
  SocialInvite,
} from "@/src/lib/api/socialPlatformPhase6Types";

export function createSocialPlatformPhase6CommunityMethods(transport: VitalHttpTransport) {
  return {
    getCrews() {
      return transport.request<{ items: CrewItem[] }>("/social/crews");
    },

    joinCrew(payload: { readonly community_id?: string; readonly invite_code?: string }) {
      return transport.request<{ community_id: string; name: string; joined: boolean }>(
        "/social/crews/join",
        { method: "POST", body: JSON.stringify(payload) }
      );
    },

    leaveCrew(communityId: string) {
      return transport.request<{ community_id: string; joined: boolean }>(
        `/social/crews/${encodeURIComponent(communityId)}/leave`,
        { method: "POST" }
      );
    },

    getCrewSprint(communityId: string) {
      return transport.request<CrewSprint>(
        `/social/crews/${encodeURIComponent(communityId)}/sprint`
      );
    },

    createSocialInvite(payload: {
      readonly invite_type: "crew" | "chaser" | "battle";
      readonly target_id?: string | null;
      readonly max_uses?: number;
      readonly expires_in_days?: number;
    }) {
      return transport.request<SocialInvite>("/social/invites", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    acceptSocialInvite(code: string) {
      return transport.request<{
        accepted: boolean;
        invite_type: string;
        target_id: string | null;
        xp_awarded: number;
      }>(`/social/invites/${encodeURIComponent(code)}/accept`, { method: "POST" });
    },

    seedColdStart() {
      return transport.request<{ seeded: boolean; official_username: string; sample_posts_count: number }>(
        "/social/cold-start/seed",
        { method: "POST" }
      );
    },

    submitModerationAppeal(payload: {
      readonly report_id?: string | null;
      readonly target_type?: ReportTargetType;
      readonly target_id?: string;
      readonly reason: string;
    }) {
      return transport.request<ModerationAppealItem>("/social/appeals", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getMyModerationStatus() {
      return transport.request<MyModerationStatusResponse>("/social/moderation/my-status");
    },

    getGrievanceOfficer() {
      return transport.request<GrievanceOfficerInfo>("/social/trust/grievance-officer");
    },

    getChallengeInvites() {
      return transport.request<{ items: ChallengeInvite[] }>("/gamification/challenges/invites");
    },

    respondChallengeInvite(inviteId: string, action: "accept" | "decline") {
      return transport.request<{ id: string; challenge_id: string; status: string; joined: boolean }>(
        `/gamification/challenges/invites/${encodeURIComponent(inviteId)}/respond`,
        { method: "POST", body: JSON.stringify({ action }) }
      );
    },

    joinChallengeByCode(inviteCode: string) {
      return transport.request<{ challenge_id: string; joined: boolean; visibility: string; title: string }>(
        "/gamification/challenges/join-by-code",
        { method: "POST", body: JSON.stringify({ invite_code: inviteCode }) }
      );
    },

    getBattleStandings(challengeId: string) {
      return transport.request<BattleStandings>(
        `/gamification/challenges/${encodeURIComponent(challengeId)}/standings`
      );
    },

    finalizeBattle(challengeId: string) {
      return transport.request<{
        challenge_id: string;
        is_active: boolean;
        already_finalized: boolean;
        summary: string;
      }>(`/gamification/challenges/${encodeURIComponent(challengeId)}/finalize`, {
        method: "POST",
      });
    },

    getLeaderboard(
      category = "consistency",
      options?: { readonly verifiedOnly?: boolean; readonly scope?: LeaderboardScope }
    ) {
      const qs = new URLSearchParams({ category });
      if (options?.verifiedOnly) qs.set("verified_only", "true");
      if (options?.scope) qs.set("scope", options.scope);
      return transport.request<{
        category?: string;
        scope?: string;
        entries: LeaderboardEntryV2[];
      }>(`/gamification/leaderboards?${qs.toString()}`);
    },
  };
}
