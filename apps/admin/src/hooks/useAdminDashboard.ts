"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  getAdminOverview,
  getCurrentUser,
  getEvidenceDetails,
  moderateCustomFood,
  resolveFoodErrorReport,
  reviewEvidence,
  updateFeatureFlag,
  type AdminSessionUser,
  type ModerateFoodPayload,
  type ResolveFoodReportPayload,
} from "@/lib/api";
import { initAdminTelemetry, reportAdminError } from "@/lib/telemetry";
import {
  EMPTY_WORKSPACE,
  fetchRoleWorkspace,
  formatAdminError,
  type ActionDescriptor,
  type WorkspaceData,
} from "./adminDashboardTypes";
import { useAdminAuthMfa } from "./useAdminAuthMfa";
import { useAdminModeration } from "./useAdminModeration";
import { useAdminPhase7 } from "./useAdminPhase7";
import { useAdminPhase8 } from "./useAdminPhase8";
import { useAdminPhase9 } from "./useAdminPhase9";

export function useAdminDashboard() {
  const [token, setToken] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<AdminSessionUser | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceData>(EMPTY_WORKSPACE);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sessionSeqRef = useRef(0);

  const refreshOverviewAfterModeration = useCallback(
    async (activeToken: string) => {
      if (sessionUser?.role !== "admin") return;
      const seq = sessionSeqRef.current;
      try {
        const overview = await getAdminOverview(activeToken);
        if (sessionSeqRef.current === seq) setWorkspace((prev) => ({ ...prev, overview }));
      } catch (err) {
        if (err instanceof Error) reportAdminError(err, { action: "refreshOverviewAfterModeration" });
      }
    },
    [sessionUser?.role]
  );

  const isAdmin = sessionUser?.role === "admin";
  const moderation = useAdminModeration({ token, onAfterMutation: refreshOverviewAfterModeration });
  const phase7 = useAdminPhase7({ token, isAdmin, onAfterMutation: refreshOverviewAfterModeration });
  const phase8 = useAdminPhase8({ token, isAdmin, onAfterMutation: refreshOverviewAfterModeration });
  const phase9 = useAdminPhase9({ token, isAdmin, onAfterMutation: refreshOverviewAfterModeration });
  const { loadModerationQueues, resetModeration } = moderation;
  const { loadPhase7Data, resetPhase7 } = phase7;
  const { loadPhase8Data, resetPhase8 } = phase8;
  const { loadPhase9Data, resetPhase9 } = phase9;

  useEffect(() => {
    initAdminTelemetry();
  }, []);

  const resetSessionState = useCallback(() => {
    setToken(null);
    setSessionUser(null);
    setWorkspace(EMPTY_WORKSPACE);
    resetModeration();
    resetPhase7();
    resetPhase8();
    resetPhase9();
  }, [resetModeration, resetPhase7, resetPhase8, resetPhase9]);

  const loadRoleData = useCallback(
    async (activeToken: string, role: string, seq: number) => {
      if (role !== "admin" && role !== "moderator") {
        setWorkspace(EMPTY_WORKSPACE);
        resetModeration();
        resetPhase7();
        resetPhase8();
        resetPhase9();
        setError(`Role "${role}" is not permitted to access operations tooling.`);
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        const [next] = await Promise.all([
          fetchRoleWorkspace(activeToken, role),
          loadModerationQueues(activeToken),
          loadPhase7Data(activeToken, role),
          loadPhase8Data(activeToken, role),
          loadPhase9Data(activeToken, role),
        ]);
        if (sessionSeqRef.current === seq) setWorkspace((prev) => ({ ...prev, ...next }));
      } catch (err) {
        if (sessionSeqRef.current !== seq) return;
        reportAdminError(err, { action: "loadRoleData", role });
        setError(formatAdminError(err instanceof Error ? err : null, "Failed to load operations dashboard."));
      } finally {
        if (sessionSeqRef.current === seq) setIsLoading(false);
      }
    },
    [loadModerationQueues, loadPhase7Data, loadPhase8Data, loadPhase9Data, resetModeration, resetPhase7, resetPhase8, resetPhase9]
  );

  const handleLoadWithJwt = useCallback(
    async (candidateToken: string) => {
      const nextSeq = ++sessionSeqRef.current;
      setIsAuthenticating(true);
      setError(null);
      try {
        const me = await getCurrentUser(candidateToken);
        if (sessionSeqRef.current !== nextSeq) return;
        if (me.role !== "admin" && me.role !== "moderator") {
          resetSessionState();
          setError(`Access denied: role "${me.role}" requires admin or moderator privileges.`);
          return;
        }
        setToken(candidateToken);
        setSessionUser(me);
        await loadRoleData(candidateToken, me.role, nextSeq);
      } catch (err) {
        if (sessionSeqRef.current !== nextSeq) return;
        resetSessionState();
        reportAdminError(err, { action: "establishSession" });
        setError(formatAdminError(err instanceof Error ? err : null, "Authentication failed."));
      } finally {
        if (sessionSeqRef.current === nextSeq) setIsAuthenticating(false);
      }
    },
    [loadRoleData, resetSessionState]
  );

  const authMfa = useAdminAuthMfa({
    sessionSeqRef,
    onEstablishJwt: handleLoadWithJwt,
    onSetAuthenticating: setIsAuthenticating,
    onSetError: setError,
  });

  async function handleConnectJwt(jwt: string) {
    authMfa.clearMfaChallenge();
    await handleLoadWithJwt(jwt);
  }

  async function handleRefresh() {
    if (!token || !sessionUser) return;
    await loadRoleData(token, sessionUser.role, sessionSeqRef.current);
  }

  function handleSignOut() {
    sessionSeqRef.current += 1;
    authMfa.clearMfaChallenge();
    resetSessionState();
    setPendingActionKey(null);
    setIsAuthenticating(false);
    setIsLoading(false);
    setError(null);
  }

  async function runPendingAction(descriptor: ActionDescriptor, work: (activeToken: string) => Promise<void>) {
    if (!token || pendingActionKey !== null) return;
    if (descriptor.requiresRoleSession && !sessionUser) return;
    setError(null);
    setPendingActionKey(descriptor.pendingKey);
    try {
      await work(token);
      if (descriptor.requiresRoleSession && sessionUser) {
        await loadRoleData(token, sessionUser.role, sessionSeqRef.current);
      }
    } catch (err) {
      reportAdminError(err, descriptor.context);
      setError(formatAdminError(err instanceof Error ? err : null, descriptor.fallbackError));
    } finally {
      setPendingActionKey(null);
    }
  }

  async function handleLoadPreview(evidenceId: string) {
    await runPendingAction(
      { pendingKey: `preview:${evidenceId}`, context: { action: "loadPreview", evidenceId }, fallbackError: "Could not load signed evidence preview." },
      async (activeToken) => {
        const detail = await getEvidenceDetails(activeToken, evidenceId);
        setWorkspace((prev) => ({ ...prev, detailsById: { ...prev.detailsById, [evidenceId]: detail } }));
      }
    );
  }

  async function handleDecideEvidence(evidenceId: string, decision: "evidence_accepted" | "rejected", reason: string) {
    await runPendingAction(
      { pendingKey: `review:${evidenceId}:${decision}`, context: { action: "reviewEvidence", evidenceId, decision }, fallbackError: "Could not submit verification review.", requiresRoleSession: true },
      (activeToken) => reviewEvidence(activeToken, evidenceId, decision, reason)
    );
  }

  async function handleToggleFlag(key: string, nextEnabled: boolean, description: string) {
    if (sessionUser?.role !== "admin") return;
    await runPendingAction(
      { pendingKey: `flag:${key}`, context: { action: "updateFeatureFlag", key }, fallbackError: `Could not update feature flag ${key}.`, requiresRoleSession: true },
      (activeToken) => updateFeatureFlag(activeToken, key, nextEnabled, description)
    );
  }

  async function handleResolveFoodReport(reportId: string, payload: ResolveFoodReportPayload) {
    await runPendingAction(
      { pendingKey: `foodReport:${reportId}:${payload.action}`, context: { action: "resolveFoodErrorReport", reportId, decision: payload.action }, fallbackError: "Could not resolve food error report.", requiresRoleSession: true },
      (activeToken) => resolveFoodErrorReport(activeToken, reportId, payload)
    );
  }

  async function handleModerateFood(foodId: string, payload: ModerateFoodPayload) {
    await runPendingAction(
      { pendingKey: `foodModerate:${foodId}:${payload.decision}`, context: { action: "moderateCustomFood", foodId, decision: payload.decision }, fallbackError: "Could not moderate custom food.", requiresRoleSession: true },
      (activeToken) => moderateCustomFood(activeToken, foodId, payload)
    );
  }

  return {
    ...workspace, ...moderation, ...phase7,
    phase8, phase9, sessionUser, isAdmin,
    mfaChallenge: authMfa.mfaChallenge,
    isAuthenticating, isLoading,
    pendingActionKey: moderation.pendingKey ?? phase7.phase7PendingKey ?? phase8.phase8PendingKey ?? phase9.phase9PendingKey ?? pendingActionKey,
    error,
    handleLoginWithPassword: authMfa.handleLoginWithPassword,
    handleSubmitMfaCode: authMfa.handleSubmitMfaCode,
    handleCancelMfa: authMfa.handleCancelMfa,
    handleLoadWithJwt: handleConnectJwt, handleRefresh, handleSignOut,
    handleLoadPreview, handleDecideEvidence, handleToggleFlag, handleResolveFoodReport, handleModerateFood,
    handlePriorityFilterChange: moderation.setPriorityFilter, handleStatusFilterChange: moderation.setStatusFilter,
    handleAppealStatusFilterChange: moderation.setAppealStatusFilter, handleActionReport: moderation.actionReportHandler,
    handleHideReport: moderation.hideReportHandler, handleResolveAppeal: moderation.resolveAppealHandler,
  } as const;
}

export type UseAdminDashboardResult = ReturnType<typeof useAdminDashboard>;
