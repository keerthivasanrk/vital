"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  VitalAdminApiError, getAdminOverview, getAiMetrics, getCurrentUser,
  getEvidenceDetails, getEvidenceReviewQueue, getFeatureFlags,
  getModerationReports, hideReportedPost, loginWithPassword,
  reviewEvidence, updateFeatureFlag,
  type AIMetrics, type AdminOverview, type AdminSessionUser,
  type EvidenceDetail, type EvidenceReviewItem, type FeatureFlagItem,
  type ModerationReport,
} from "@/lib/api";
import { initAdminTelemetry, reportAdminError } from "@/lib/telemetry";

interface WorkspaceData {
  readonly overview: AdminOverview | null;
  readonly reviews: readonly EvidenceReviewItem[];
  readonly detailsById: Readonly<Record<string, EvidenceDetail>>;
  readonly reports: readonly ModerationReport[];
  readonly aiMetrics: AIMetrics | null;
  readonly featureFlags: readonly FeatureFlagItem[];
}

interface ActionDescriptor {
  readonly pendingKey: string;
  readonly context: Readonly<Record<string, string>>;
  readonly fallbackError: string;
  readonly requiresRoleSession?: boolean;
}

const EMPTY_WORKSPACE: WorkspaceData = {
  overview: null, reviews: [], detailsById: {},
  reports: [], aiMetrics: null, featureFlags: [],
};

function formatError(err: Error | null, fallback: string): string {
  if (err instanceof VitalAdminApiError) {
    return err.message;
  }
  return err && err.message.trim() ? err.message : fallback;
}

export function useAdminDashboard() {
  const [token, setToken] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<AdminSessionUser | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceData>(EMPTY_WORKSPACE);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sessionSeqRef = useRef(0);

  useEffect(() => {
    initAdminTelemetry();
  }, []);

  const resetSessionState = useCallback(() => {
    setToken(null);
    setSessionUser(null);
    setWorkspace(EMPTY_WORKSPACE);
  }, []);

  const loadRoleData = useCallback(async (activeToken: string, role: string, seq: number) => {
    if (role !== "admin" && role !== "moderator") {
      setWorkspace(EMPTY_WORKSPACE);
      setError(`Role "${role}" is not permitted to access operations tooling.`);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const [reviews, reports, overview, aiMetrics, featureFlags] = await Promise.all([
        getEvidenceReviewQueue(activeToken),
        getModerationReports(activeToken),
        role === "admin" ? getAdminOverview(activeToken) : Promise.resolve(null),
        role === "admin" ? getAiMetrics(activeToken) : Promise.resolve(null),
        role === "admin" ? getFeatureFlags(activeToken) : Promise.resolve([]),
      ]);
      if (sessionSeqRef.current !== seq) return;
      setWorkspace((prev) => ({ ...prev, reviews, reports, overview, aiMetrics, featureFlags }));
    } catch (err) {
      if (sessionSeqRef.current !== seq) return;
      reportAdminError(err, { action: "loadRoleData", role });
      setError(formatError(err instanceof Error ? err : null, "Failed to load operations dashboard."));
    } finally {
      if (sessionSeqRef.current === seq) setIsLoading(false);
    }
  }, []);

  const handleLoadWithJwt = useCallback(
    async (candidateToken: string) => {
      const nextSeq = sessionSeqRef.current + 1;
      sessionSeqRef.current = nextSeq;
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
        setError(formatError(err instanceof Error ? err : null, "Authentication failed."));
      } finally {
        if (sessionSeqRef.current === nextSeq) setIsAuthenticating(false);
      }
    },
    [loadRoleData, resetSessionState]
  );

  async function handleLoginWithPassword(email: string, password: string) {
    const nextSeq = sessionSeqRef.current + 1;
    sessionSeqRef.current = nextSeq;
    setIsAuthenticating(true);
    setError(null);
    try {
      const pair = await loginWithPassword(email, password);
      if (sessionSeqRef.current !== nextSeq) return;
      await handleLoadWithJwt(pair.access_token);
    } catch (err) {
      if (sessionSeqRef.current !== nextSeq) return;
      reportAdminError(err, { action: "loginWithPassword" });
      setError(formatError(err instanceof Error ? err : null, "Sign in failed."));
      setIsAuthenticating(false);
    }
  }

  async function handleRefresh() {
    if (!token || !sessionUser) return;
    await loadRoleData(token, sessionUser.role, sessionSeqRef.current);
  }

  function handleSignOut() {
    sessionSeqRef.current += 1;
    resetSessionState();
    setPendingActionKey(null);
    setIsAuthenticating(false);
    setIsLoading(false);
    setError(null);
  }

  async function runPendingAction(
    descriptor: ActionDescriptor,
    work: (activeToken: string) => Promise<void>
  ) {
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
      setError(formatError(err instanceof Error ? err : null, descriptor.fallbackError));
    } finally {
      setPendingActionKey(null);
    }
  }

  async function handleLoadPreview(evidenceId: string) {
    await runPendingAction(
      {
        pendingKey: `preview:${evidenceId}`,
        context: { action: "loadPreview", evidenceId },
        fallbackError: "Could not load signed evidence preview.",
      },
      async (activeToken) => {
        const detail = await getEvidenceDetails(activeToken, evidenceId);
        setWorkspace((prev) => ({
          ...prev,
          detailsById: { ...prev.detailsById, [evidenceId]: detail },
        }));
      }
    );
  }

  async function handleDecideEvidence(
    evidenceId: string,
    decision: "evidence_accepted" | "rejected",
    reason: string
  ) {
    await runPendingAction(
      {
        pendingKey: `review:${evidenceId}:${decision}`,
        context: { action: "reviewEvidence", evidenceId, decision },
        fallbackError: "Could not submit verification review.",
        requiresRoleSession: true,
      },
      (activeToken) => reviewEvidence(activeToken, evidenceId, decision, reason)
    );
  }

  async function handleHideReport(reportId: string) {
    await runPendingAction(
      {
        pendingKey: `hide:${reportId}`,
        context: { action: "hideReportedPost", reportId },
        fallbackError: "Could not hide reported content.",
        requiresRoleSession: true,
      },
      (activeToken) => hideReportedPost(activeToken, reportId)
    );
  }

  async function handleToggleFlag(key: string, nextEnabled: boolean, description: string) {
    if (sessionUser?.role !== "admin") return;
    await runPendingAction(
      {
        pendingKey: `flag:${key}`,
        context: { action: "updateFeatureFlag", key },
        fallbackError: `Could not update feature flag ${key}.`,
        requiresRoleSession: true,
      },
      (activeToken) => updateFeatureFlag(activeToken, key, nextEnabled, description)
    );
  }

  return {
    ...workspace,
    sessionUser,
    isAdmin: sessionUser?.role === "admin",
    isAuthenticating,
    isLoading,
    pendingActionKey,
    error,
    handleLoginWithPassword, handleLoadWithJwt, handleRefresh, handleSignOut,
    handleLoadPreview, handleDecideEvidence, handleHideReport, handleToggleFlag,
  } as const;
}

export type UseAdminDashboardResult = ReturnType<typeof useAdminDashboard>;
