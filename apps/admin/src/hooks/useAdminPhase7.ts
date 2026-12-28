"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  adminApi,
  filterAndSortFraudSignals,
  type FraudSignalFilter,
  type FraudSignalQuery,
  type FraudSignalTypeFilter,
  type NotificationKillSwitchResult,
  type NotificationMetricsSummary,
  type VerificationFraudSignalItem,
} from "@/lib/api";
import { reportAdminError } from "@/lib/telemetry";
import { fetchPhase7Workspace, formatAdminError } from "./adminDashboardTypes";

export interface UseAdminPhase7Options {
  readonly token: string | null;
  readonly isAdmin: boolean;
  readonly onAfterMutation?: (activeToken: string) => Promise<void>;
}

function buildFraudQuery(
  ackFilter: FraudSignalFilter,
  typeFilter: FraudSignalTypeFilter
): FraudSignalQuery {
  return {
    ...(ackFilter === "open" ? { acknowledged: false } : {}),
    ...(ackFilter === "acknowledged" ? { acknowledged: true } : {}),
    ...(typeFilter !== "all" ? { signal_type: typeFilter } : {}),
    limit: 100,
  };
}

export function useAdminPhase7({ token, isAdmin, onAfterMutation }: UseAdminPhase7Options) {
  const [notificationMetrics, setNotificationMetrics] =
    useState<NotificationMetricsSummary | null>(null);
  const [lastKillSwitchResult, setLastKillSwitchResult] =
    useState<NotificationKillSwitchResult | null>(null);
  const [rawFraudSignals, setRawFraudSignals] =
    useState<readonly VerificationFraudSignalItem[]>([]);
  const [fraudSignalsTotal, setFraudSignalsTotal] = useState(0);
  const [fraudFilter, setFraudFilter] = useState<FraudSignalFilter>("open");
  const [fraudSignalTypeFilter, setFraudSignalTypeFilter] =
    useState<FraudSignalTypeFilter>("all");
  const [phase7PendingKey, setPhase7PendingKey] = useState<string | null>(null);
  const [phase7Error, setPhase7Error] = useState<string | null>(null);
  const [isLoadingPhase7, setIsLoadingPhase7] = useState(false);

  const loadSeqRef = useRef(0);
  const fraudSeqRef = useRef(0);

  const resetPhase7 = useCallback(() => {
    loadSeqRef.current += 1;
    fraudSeqRef.current += 1;
    setNotificationMetrics(null);
    setLastKillSwitchResult(null);
    setRawFraudSignals([]);
    setFraudSignalsTotal(0);
    setFraudFilter("open");
    setFraudSignalTypeFilter("all");
    setPhase7PendingKey(null);
    setPhase7Error(null);
    setIsLoadingPhase7(false);
  }, []);

  const fetchFraudSignalsOnly = useCallback(
    async (
      activeToken: string,
      nextAckFilter: FraudSignalFilter,
      nextTypeFilter: FraudSignalTypeFilter
    ) => {
      const seq = fraudSeqRef.current + 1;
      fraudSeqRef.current = seq;
      setIsLoadingPhase7(true);
      try {
        const resp = await adminApi.listFraudSignals(
          activeToken,
          buildFraudQuery(nextAckFilter, nextTypeFilter)
        );
        if (fraudSeqRef.current === seq) {
          setRawFraudSignals(resp.items);
          setFraudSignalsTotal(resp.total);
        }
      } catch (err) {
        if (fraudSeqRef.current !== seq) return;
        reportAdminError(err, { action: "listFraudSignals" });
        setPhase7Error(
          formatAdminError(err instanceof Error ? err : null, "Failed to load fraud signals.")
        );
      } finally {
        if (fraudSeqRef.current === seq) setIsLoadingPhase7(false);
      }
    },
    []
  );

  const loadPhase7Data = useCallback(
    async (activeToken: string, role: string) => {
      const seq = loadSeqRef.current + 1;
      loadSeqRef.current = seq;
      setPhase7Error(null);
      setIsLoadingPhase7(true);
      try {
        const next = await fetchPhase7Workspace(
          activeToken,
          role,
          buildFraudQuery(fraudFilter, fraudSignalTypeFilter)
        );
        if (loadSeqRef.current === seq) {
          setNotificationMetrics(next.notificationMetrics);
          setRawFraudSignals(next.fraudSignals);
          setFraudSignalsTotal(next.fraudSignalsTotal);
        }
      } catch (err) {
        if (loadSeqRef.current !== seq) return;
        reportAdminError(err, { action: "loadPhase7Data", role });
        setPhase7Error(
          formatAdminError(
            err instanceof Error ? err : null,
            "Failed to load notification ops & fraud signals."
          )
        );
      } finally {
        if (loadSeqRef.current === seq) setIsLoadingPhase7(false);
      }
    },
    [fraudFilter, fraudSignalTypeFilter]
  );

  const handleFraudFilterChange = useCallback(
    (next: FraudSignalFilter) => {
      setFraudFilter(next);
      setPhase7Error(null);
      if (token) void fetchFraudSignalsOnly(token, next, fraudSignalTypeFilter);
    },
    [fetchFraudSignalsOnly, fraudSignalTypeFilter, token]
  );

  const handleFraudSignalTypeChange = useCallback(
    (next: FraudSignalTypeFilter) => {
      setFraudSignalTypeFilter(next);
      setPhase7Error(null);
      if (token) void fetchFraudSignalsOnly(token, fraudFilter, next);
    },
    [fetchFraudSignalsOnly, fraudFilter, token]
  );

  async function handleToggleKillSwitch(enabled: boolean, note: string): Promise<boolean> {
    if (!token || !isAdmin || phase7PendingKey !== null) return false;
    setPhase7Error(null);
    setPhase7PendingKey("notifKillSwitch");
    try {
      const result = await adminApi.toggleNotificationKillSwitch(token, { enabled, note });
      setLastKillSwitchResult(result);
      const refreshedMetrics = await adminApi.getNotificationMetrics(token);
      setNotificationMetrics(refreshedMetrics);
      return true;
    } catch (err) {
      reportAdminError(err, { action: "toggleNotificationKillSwitch", enabled: String(enabled) });
      setPhase7Error(
        formatAdminError(
          err instanceof Error ? err : null,
          "Could not toggle notification kill switch."
        )
      );
      return false;
    } finally {
      setPhase7PendingKey(null);
    }
  }

  async function handleAcknowledgeFraudSignal(signalId: string, note = ""): Promise<boolean> {
    if (!token || phase7PendingKey !== null) return false;
    setPhase7Error(null);
    setPhase7PendingKey(`fraudAck:${signalId}`);
    try {
      await adminApi.acknowledgeFraudSignal(token, signalId, { note });
      await fetchFraudSignalsOnly(token, fraudFilter, fraudSignalTypeFilter);
      if (onAfterMutation) await onAfterMutation(token);
      return true;
    } catch (err) {
      reportAdminError(err, { action: "acknowledgeFraudSignal", signalId });
      setPhase7Error(
        formatAdminError(err instanceof Error ? err : null, "Could not acknowledge fraud signal.")
      );
      return false;
    } finally {
      setPhase7PendingKey(null);
    }
  }

  const fraudSignals = useMemo(
    () => filterAndSortFraudSignals(rawFraudSignals, fraudFilter, fraudSignalTypeFilter),
    [fraudFilter, fraudSignalTypeFilter, rawFraudSignals]
  );

  const openFraudSignalsCount = useMemo(
    () => rawFraudSignals.filter((item) => !item.acknowledged).length,
    [rawFraudSignals]
  );

  return {
    notificationMetrics,
    lastKillSwitchResult,
    fraudSignals,
    fraudSignalsTotal,
    openFraudSignalsCount,
    fraudFilter,
    fraudSignalTypeFilter,
    phase7PendingKey,
    phase7Error,
    isLoadingPhase7,
    loadPhase7Data,
    resetPhase7,
    handleToggleKillSwitch,
    handleAcknowledgeFraudSignal,
    handleFraudFilterChange,
    handleFraudSignalTypeChange,
  } as const;
}
