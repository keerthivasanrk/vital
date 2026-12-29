import { useCallback, useState } from "react";
import type { FollowListUser } from "@/src/components/you/YouSheets";
import type { YouTabId } from "@/src/components/you/YouTabContent";
import {
  type FollowRequestItem,
  type MutedUserItem,
  type SocialUserProfile,
  type SuggestedChaserItem,
  type UserShowcaseResponse,
  vitalClient,
} from "@/src/lib/api";

export function useYouProfileState(userId: string | null, refreshMe: () => Promise<void>) {
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [profile, setProfile] = useState<SocialUserProfile | null>(null);
  const [showcase, setShowcase] = useState<UserShowcaseResponse | null>(null);
  const [tab, setTab] = useState<YouTabId>("showcase");

  const [showEdit, setShowEdit] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editBio, setEditBio] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editCity, setEditCity] = useState("");

  const [followSheet, setFollowSheet] = useState<"chasers" | "chasing" | null>(null);
  const [followList, setFollowList] = useState<FollowListUser[]>([]);
  const [showQrSheet, setShowQrSheet] = useState(false);
  const [showRequestsSheet, setShowRequestsSheet] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [followRequests, setFollowRequests] = useState<FollowRequestItem[]>([]);
  const [mutedUsers, setMutedUsers] = useState<MutedUserItem[]>([]);
  const [chasers, setChasers] = useState<FollowListUser[]>([]);
  const [suggestedChasers, setSuggestedChasers] = useState<SuggestedChaserItem[]>([]);
  const [chaseStatuses, setChaseStatuses] = useState<Record<string, string>>({});
  const [subPlan, setSubPlan] = useState<string>("free");

  const loadAuxData = useCallback(async (uid: string) => {
    const [scRes, reqRes, muteRes, sugRes, chasersRes, subRes] = await Promise.allSettled([
      vitalClient.getUserShowcase(uid),
      vitalClient.getFollowRequests(),
      vitalClient.getMutedUsers(),
      vitalClient.getSuggestedChasers(10),
      vitalClient.getChasers(uid),
      vitalClient.getSubscription(),
    ]);
    if (scRes.status === "fulfilled") setShowcase(scRes.value);
    if (reqRes.status === "fulfilled") setFollowRequests(reqRes.value.items);
    if (muteRes.status === "fulfilled") setMutedUsers(muteRes.value.items);
    if (sugRes.status === "fulfilled") setSuggestedChasers(sugRes.value.items);
    if (chasersRes.status === "fulfilled") setChasers(chasersRes.value.items);
    if (subRes.status === "fulfilled" && subRes.value?.plan_code) {
      setSubPlan(subRes.value.plan_code);
    }
  }, []);

  const loadYou = useCallback(async () => {
    if (!userId) return;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const p = await vitalClient.getSocialProfile(userId);
      setProfile(p);
      setEditBio(p.bio ?? "");
      setEditUsername(p.username ?? "");
      setEditCity(p.location_city ?? "");
      await loadAuxData(userId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load your profile.");
    } finally {
      setRefreshing(false);
    }
  }, [loadAuxData, userId]);

  async function openFollowList(kind: "chasers" | "chasing"): Promise<void> {
    if (!userId) return;
    setSheetError(null);
    setFollowSheet(kind);
    try {
      const res =
        kind === "chasers"
          ? await vitalClient.getChasers(userId)
          : await vitalClient.getChasing(userId);
      setFollowList(res.items);
    } catch (err) {
      setFollowList([]);
      setSheetError(err instanceof Error ? err.message : `Could not load ${kind}.`);
    }
  }

  async function handleSaveProfile(): Promise<void> {
    if (savingProfile) return;
    setSavingProfile(true);
    setSheetError(null);
    try {
      await vitalClient.updateProfile({
        username: editUsername.trim() || undefined,
        bio: editBio.trim(),
        location_city: editCity.trim() || undefined,
      });
      await refreshMe();
      setShowEdit(false);
      await loadYou();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not save profile changes.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleRespondRequest(
    requestId: string,
    action: "accept" | "reject"
  ): Promise<void> {
    if (busyId) return;
    setBusyId(requestId);
    setSheetError(null);
    try {
      await vitalClient.respondFollowRequest(requestId, action);
      setFollowRequests((prev) => prev.filter((r) => r.id !== requestId));
      if (userId) await loadAuxData(userId);
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not update follow request.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleUnmuteUser(targetId: string): Promise<void> {
    if (busyId) return;
    setBusyId(targetId);
    setSheetError(null);
    try {
      await vitalClient.unmuteUser(targetId);
      setMutedUsers((prev) => prev.filter((u) => u.user_id !== targetId));
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not unmute user.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveChaser(followerId: string): Promise<void> {
    if (busyId) return;
    setBusyId(followerId);
    setSheetError(null);
    try {
      await vitalClient.removeChaser(followerId);
      setChasers((prev) => prev.filter((u) => u.user_id !== followerId));
      await loadYou();
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not remove chaser.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleChaseSuggested(targetId: string): Promise<void> {
    if (busyId) return;
    setBusyId(targetId);
    setSheetError(null);
    try {
      const res = await vitalClient.followUser(targetId);
      setChaseStatuses((prev) => ({
        ...prev,
        [targetId]: res?.status ?? (res?.chasing ? "accepted" : "pending"),
      }));
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : "Could not chase athlete.");
    } finally {
      setBusyId(null);
    }
  }

  return {
    refreshing, errorMsg, sheetError, setSheetError, profile, showcase, tab, setTab,
    showEdit, setShowEdit, savingProfile, editBio, setEditBio, editUsername, setEditUsername,
    editCity, setEditCity, followSheet, setFollowSheet, followList, showQrSheet, setShowQrSheet,
    showRequestsSheet, setShowRequestsSheet, busyId, followRequests, mutedUsers, chasers,
    suggestedChasers, chaseStatuses, subPlan, loadYou, openFollowList, handleSaveProfile,
    handleRespondRequest, handleUnmuteUser, handleRemoveChaser, handleChaseSuggested,
  };
}
