import { useCallback, useState } from "react";
import type { CrewCommunityPreview } from "@/src/components/battles/BattlesCommunitySections";
import type { ChaserPickerItem } from "@/src/components/battles/BattleWizardSheet";
import {
  type BattleStandings,
  type ChallengeInvite,
  type ChallengeItemV2,
  type CreateBattleInput,
  type LeaderboardEntryV2,
  type LeaderboardScope,
  type LeagueOverviewResponse,
  vitalClient,
} from "@/src/lib/api";
import type { LeaderboardCategory } from "@/src/lib/copy";

export function useBattlesState(userId: string | null) {
  const [lbCategory, setLbCategory] = useState<LeaderboardCategory>("consistency");
  const [lbScope, setLbScope] = useState<LeaderboardScope>("global");
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [challenges, setChallenges] = useState<ChallengeItemV2[]>([]);
  const [invites, setInvites] = useState<ChallengeInvite[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryV2[]>([]);
  const [achievements, setAchievements] = useState<
    { id: string; name: string; description: string; xp_bonus: number; unlocked: boolean }[]
  >([]);
  const [communities, setCommunities] = useState<CrewCommunityPreview[]>([]);
  const [chasers, setChasers] = useState<ChaserPickerItem[]>([]);
  const [leagues, setLeagues] = useState<LeagueOverviewResponse | null>(null);

  const [showWizard, setShowWizard] = useState(false);
  const [standings, setStandings] = useState<BattleStandings | null>(null);
  const [showStandings, setShowStandings] = useState(false);
  const [loadingStandings, setLoadingStandings] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [finalizeSummary, setFinalizeSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [ch, lb, ach, crewsRes, invRes, chasersRes, leaguesRes] = await Promise.allSettled([
        vitalClient.getChallenges(),
        vitalClient.getLeaderboard(lbCategory, { scope: lbScope, verifiedOnly }),
        vitalClient.getAchievements(),
        vitalClient.getCrews(),
        vitalClient.getChallengeInvites(),
        userId ? vitalClient.getChasers(userId) : Promise.resolve({ items: [] }),
        vitalClient.getLeagues(),
      ]);

      if (ch.status === "fulfilled") setChallenges(ch.value);
      else throw ch.reason;

      if (lb.status === "fulfilled") setLeaderboard(lb.value.entries);
      if (ach.status === "fulfilled") setAchievements(ach.value);
      if (crewsRes.status === "fulfilled") {
        setCommunities(crewsRes.value.items);
      } else {
        const commFallback = await vitalClient.getCommunities();
        setCommunities(commFallback);
      }
      if (invRes.status === "fulfilled") {
        setInvites(invRes.value.items.filter((i) => i.status === "pending"));
      }
      if (chasersRes.status === "fulfilled") {
        setChasers(chasersRes.value.items);
      }
      if (leaguesRes.status === "fulfilled") {
        setLeagues(leaguesRes.value);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load Battles & Trophies.");
    }
  }, [lbCategory, lbScope, userId, verifiedOnly]);

  async function handleCreateBattle(input: CreateBattleInput): Promise<void> {
    if (busy) return;
    setBusy(true);
    setSheetError(null);
    try {
      await vitalClient.createChallenge(input.title, {
        category: input.category,
        visibility: input.visibility,
        handicap_mode: input.handicap_mode,
        duration_days: input.duration_days,
        invitee_user_ids: input.invitee_user_ids,
      });
      setShowWizard(false);
      setStatusMsg("7-day Battle created.");
      await loadAll();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not create battle.");
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinByCode(code: string): Promise<void> {
    if (!code.trim() || busy) return;
    setBusy(true);
    setSheetError(null);
    try {
      const joined = await vitalClient.joinChallengeByCode(code.trim().toUpperCase());
      setShowWizard(false);
      setStatusMsg(`Joined battle: ${joined.title}.`);
      await loadAll();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Invalid or unavailable invite code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRespondInvite(inviteId: string, action: "accept" | "decline"): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.respondChallengeInvite(inviteId, action);
      setStatusMsg(action === "accept" ? "Battle invite accepted." : "Battle invite declined.");
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not respond to battle invite.");
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinChallenge(id: string): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.joinChallenge(id);
      setStatusMsg("Joined battle.");
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not join battle.");
    } finally {
      setBusy(false);
    }
  }

  async function openStandings(challengeId: string): Promise<void> {
    setSheetError(null);
    setFinalizeSummary(null);
    setShowStandings(true);
    setLoadingStandings(true);
    try {
      const res = await vitalClient.getBattleStandings(challengeId);
      setStandings(res);
    } catch (err) {
      setStandings(null);
      setSheetError(err instanceof Error ? err.message : "Could not load battle standings.");
    } finally {
      setLoadingStandings(false);
    }
  }

  async function handleFinalizeBattle(challengeId: string): Promise<void> {
    if (finalizing) return;
    setFinalizing(true);
    setSheetError(null);
    try {
      const res = await vitalClient.finalizeBattle(challengeId);
      setFinalizeSummary(res.summary);
      await loadAll();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not finalize battle.");
    } finally {
      setFinalizing(false);
    }
  }

  async function handleJoinCommunity(id: string, name: string): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.joinCrew({ community_id: id });
      setStatusMsg(`Joined ${name}.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not join crew.");
    } finally {
      setBusy(false);
    }
  }

  return {
    lbCategory, setLbCategory, lbScope, setLbScope, verifiedOnly, setVerifiedOnly,
    challenges, invites, leaderboard, achievements, communities, chasers, leagues,
    showWizard, setShowWizard, standings, showStandings, setShowStandings,
    loadingStandings, finalizing, finalizeSummary, busy, statusMsg, errorMsg,
    sheetError, setSheetError, loadAll, handleCreateBattle, handleJoinByCode,
    handleRespondInvite, handleJoinChallenge, openStandings, handleFinalizeBattle,
    handleJoinCommunity,
  };
}
