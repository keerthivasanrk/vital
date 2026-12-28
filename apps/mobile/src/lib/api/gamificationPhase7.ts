import type {
  DailyDropClaimResponse,
  DailyDropStatusResponse,
  EquipRewardResponse,
  FlexCardCreateInput,
  FlexCardItem,
  FlexCardListResponse,
  LeagueOverviewResponse,
  RewardsCatalogResponse,
  RhythmSummaryResponse,
  TrophyCatalogResponse,
  TrophyItem,
  WidgetSnapshotResponse,
} from "@/src/lib/api/gamificationPhase7Types";
import { VitalHttpTransport } from "@/src/lib/api/httpClient";

function normalizeTrophyCatalog(
  payload: TrophyCatalogResponse | readonly TrophyItem[]
): TrophyCatalogResponse {
  if (Array.isArray(payload)) {
    const items = payload as readonly TrophyItem[];
    return {
      items,
      total_trophies: items.length,
      unlocked_count: items.filter((item) => item.unlocked).length,
    };
  }
  return payload as TrophyCatalogResponse;
}

export function createGamificationPhase7Methods(transport: VitalHttpTransport) {
  return {
    async getTrophies(): Promise<TrophyCatalogResponse> {
      const res = await transport.request<TrophyCatalogResponse | readonly TrophyItem[]>(
        "/gamification/achievements"
      );
      return normalizeTrophyCatalog(res);
    },

    getRhythm() {
      return transport.request<RhythmSummaryResponse>("/gamification/rhythm");
    },

    updateRhythmGoal(weeklyGoalDays: number) {
      return transport.request<RhythmSummaryResponse>("/gamification/rhythm/goal", {
        method: "PUT",
        body: JSON.stringify({ weekly_goal_days: weeklyGoalDays }),
      });
    },

    useRecoveryPass(idempotencyKey?: string) {
      return transport.request<RhythmSummaryResponse>("/gamification/rhythm/recovery-pass", {
        method: "POST",
        ...(idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : {}),
      });
    },

    getRewards() {
      return transport.request<RewardsCatalogResponse>("/gamification/rewards");
    },

    equipReward(code: string) {
      return transport.request<EquipRewardResponse>(
        `/gamification/rewards/${encodeURIComponent(code)}/equip`,
        { method: "POST" }
      );
    },

    getDailyDrop() {
      return transport.request<DailyDropStatusResponse>("/gamification/daily-drop");
    },

    claimDailyDrop(idempotencyKey?: string) {
      return transport.request<DailyDropClaimResponse>("/gamification/daily-drop/claim", {
        method: "POST",
        ...(idempotencyKey ? { headers: { "Idempotency-Key": idempotencyKey } } : {}),
      });
    },

    getLeagues() {
      return transport.request<LeagueOverviewResponse>("/gamification/leagues");
    },

    getFlexCards(limit = 20) {
      return transport.request<FlexCardListResponse>(
        `/gamification/flex-cards?limit=${encodeURIComponent(String(limit))}`
      );
    },

    createFlexCard(payload: FlexCardCreateInput) {
      return transport.request<FlexCardItem>("/gamification/flex-cards", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    getWidgetSnapshot() {
      return transport.request<WidgetSnapshotResponse>("/gamification/widgets/snapshot");
    },
  };
}
