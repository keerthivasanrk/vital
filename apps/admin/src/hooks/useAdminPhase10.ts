"use client";

import { useCallback, useRef, useState } from "react";
import {
  evaluateRolloutGate,
  type AdminAnalyticsDashboard,
  type ReleaseRolloutItem,
  type RolloutEvaluatePayload,
} from "@/lib/api";
import { reportAdminError } from "@/lib/telemetry";
import {
  EMPTY_PHASE10_WORKSPACE,
  fetchPhase10Workspace,
  formatAdminError,
  type Phase10WorkspaceData,
} from "./adminDashboardTypes";

export interface UseAdminPhase10Options {
  readonly token: string | null;
  readonly isAdmin: boolean;
  readonly onAfterMutation?: (activeToken: string) => Promise<void>;
}

export function useAdminPhase10({ token, isAdmin, onAfterMutation }: UseAdminPhase10Options) {
  const [workspace, setWorkspace] = useState<Phase10WorkspaceData>(EMPTY_PHASE10_WORKSPACE);
  const [lastEvaluatedRollout, setLastEvaluatedRollout] = useState<ReleaseRolloutItem | null>(null);
  const [phase10PendingKey, setPhase10PendingKey] = useState<string | null>(null);
  const [phase10Error, setPhase10Error] = useState<string | null>(null);
  const [isLoadingPhase10, setIsLoadingPhase10] = useState(false);

  const loadSeqRef = useRef(0);

  const resetPhase10 = useCallback(() => {
    loadSeqRef.current += 1;
    setWorkspace(EMPTY_PHASE10_WORKSPACE);
    setLastEvaluatedRollout(null);
    setPhase10PendingKey(null);
    setPhase10Error(null);
    setIsLoadingPhase10(false);
  }, []);

  const loadPhase10Data = useCallback(async (activeToken: string, role: string) => {
    if (role !== "admin") {
      setWorkspace(EMPTY_PHASE10_WORKSPACE);
      setLastEvaluatedRollout(null);
      setPhase10Error(null);
      setIsLoadingPhase10(false);
      return;
    }
    const seq = ++loadSeqRef.current;
    setPhase10Error(null);
    setIsLoadingPhase10(true);
    try {
      const next = await fetchPhase10Workspace(activeToken, role);
      if (loadSeqRef.current === seq) {
        setWorkspace(next);
      }
    } catch (err) {
      if (loadSeqRef.current !== seq) return;
      reportAdminError(err, { action: "loadPhase10Data", role });
      setPhase10Error(
        formatAdminError(
          err instanceof Error ? err : null,
          "Failed to load launch analytics & rollout gates."
        )
      );
    } finally {
      if (loadSeqRef.current === seq) {
        setIsLoadingPhase10(false);
      }
    }
  }, []);

  async function handleEvaluateRollout(
    payload: RolloutEvaluatePayload
  ): Promise<ReleaseRolloutItem | null> {
    if (!token || !isAdmin || phase10PendingKey !== null) {
      return null;
    }
    setPhase10Error(null);
    setPhase10PendingKey("rolloutEvaluate");
    try {
      const evaluated = await evaluateRolloutGate(token, payload);
      setLastEvaluatedRollout(evaluated);
      await loadPhase10Data(token, "admin");
      if (onAfterMutation) {
        await onAfterMutation(token);
      }
      return evaluated;
    } catch (err) {
      reportAdminError(err, {
        action: "evaluateRolloutGate",
        version: payload.version,
        channel: payload.channel,
      });
      setPhase10Error(
        formatAdminError(
          err instanceof Error ? err : null,
          "Could not evaluate staged rollout gate."
        )
      );
      return null;
    } finally {
      setPhase10PendingKey(null);
    }
  }

  const analyticsDashboard: AdminAnalyticsDashboard | null = workspace.analyticsDashboard;

  return {
    analyticsDashboard,
    lastEvaluatedRollout,
    phase10PendingKey,
    phase10Error,
    isLoadingPhase10,
    loadPhase10Data,
    resetPhase10,
    handleEvaluateRollout,
  } as const;
}

export type UseAdminPhase10Result = ReturnType<typeof useAdminPhase10>;
