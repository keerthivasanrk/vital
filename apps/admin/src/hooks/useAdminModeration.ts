"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  adminApi,
  type AppealResolvePayload,
  type ModerationActionPayload,
  type ModerationAppealItem,
  type ModerationReportItem,
} from "@/lib/api";
import {
  filterAndSortAppeals,
  filterAndSortReports,
  isActiveModerationStatus,
  type AppealStatusFilter,
  type PriorityFilter,
  type ReportStatusFilter,
} from "@/lib/moderationSla";
import { reportAdminError } from "@/lib/telemetry";
import { formatAdminError } from "./adminDashboardTypes";

export type { AppealStatusFilter, PriorityFilter, ReportStatusFilter };

export interface UseAdminModerationOptions {
  readonly token: string | null;
  readonly onAfterMutation?: (activeToken: string) => Promise<void>;
}

export function useAdminModeration({ token, onAfterMutation }: UseAdminModerationOptions) {
  const [rawReports, setRawReports] = useState<readonly ModerationReportItem[]>([]);
  const [rawAppeals, setRawAppeals] = useState<readonly ModerationAppealItem[]>([]);
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>("all");
  const [appealStatusFilter, setAppealStatusFilter] = useState<AppealStatusFilter>("all");
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isLoadingModeration, setIsLoadingModeration] = useState(false);

  const reportsSeqRef = useRef(0);
  const appealsSeqRef = useRef(0);

  const resetModeration = useCallback(() => {
    reportsSeqRef.current += 1;
    appealsSeqRef.current += 1;
    setRawReports([]);
    setRawAppeals([]);
    setPriorityFilter("all");
    setStatusFilter("all");
    setAppealStatusFilter("all");
    setPendingKey(null);
    setActionError(null);
    setIsLoadingModeration(false);
  }, []);

  const fetchReportsOnly = useCallback(
    async (activeToken: string, nextStatus: ReportStatusFilter, nextPriority: PriorityFilter) => {
      const seq = reportsSeqRef.current + 1;
      reportsSeqRef.current = seq;
      const queryStatus = nextStatus === "all" || nextStatus === "resolved" ? undefined : nextStatus;
      const queryTier =
        nextPriority === "all" || nextPriority === "breached" ? undefined : nextPriority;
      setIsLoadingModeration(true);
      try {
        const items = await adminApi.listReports(activeToken, {
          ...(queryStatus ? { status: queryStatus } : {}),
          ...(queryTier ? { priority_tier: queryTier } : {}),
        });
        if (reportsSeqRef.current === seq) setRawReports(items);
      } catch (err) {
        if (reportsSeqRef.current !== seq) return;
        reportAdminError(err, { action: "listReports" });
        setActionError(formatAdminError(err instanceof Error ? err : null, "Failed to load moderation reports."));
      } finally {
        if (reportsSeqRef.current === seq) setIsLoadingModeration(false);
      }
    },
    []
  );

  const fetchAppealsOnly = useCallback(
    async (activeToken: string, nextAppealStatus: AppealStatusFilter) => {
      const seq = appealsSeqRef.current + 1;
      appealsSeqRef.current = seq;
      const statusParam = nextAppealStatus === "all" ? undefined : nextAppealStatus;
      try {
        const items = await adminApi.listAppeals(activeToken, statusParam);
        if (appealsSeqRef.current === seq) setRawAppeals(items);
      } catch (err) {
        if (appealsSeqRef.current !== seq) return;
        reportAdminError(err, { action: "listAppeals" });
        setActionError(formatAdminError(err instanceof Error ? err : null, "Failed to load moderation appeals."));
      }
    },
    []
  );

  const loadModerationQueues = useCallback(
    async (
      activeToken: string,
      overrides?: {
        readonly status?: ReportStatusFilter;
        readonly priority?: PriorityFilter;
        readonly appealStatus?: AppealStatusFilter;
      }
    ) => {
      setActionError(null);
      await Promise.all([
        fetchReportsOnly(activeToken, overrides?.status ?? statusFilter, overrides?.priority ?? priorityFilter),
        fetchAppealsOnly(activeToken, overrides?.appealStatus ?? appealStatusFilter),
      ]);
    },
    [appealStatusFilter, fetchAppealsOnly, fetchReportsOnly, priorityFilter, statusFilter]
  );

  const changePriorityFilter = useCallback(
    (next: PriorityFilter) => {
      setPriorityFilter(next);
      setActionError(null);
      if (token) void fetchReportsOnly(token, statusFilter, next);
    },
    [fetchReportsOnly, statusFilter, token]
  );

  const changeStatusFilter = useCallback(
    (next: ReportStatusFilter) => {
      setStatusFilter(next);
      setActionError(null);
      if (token) void fetchReportsOnly(token, next, priorityFilter);
    },
    [fetchReportsOnly, priorityFilter, token]
  );

  const changeAppealStatusFilter = useCallback(
    (next: AppealStatusFilter) => {
      setAppealStatusFilter(next);
      setActionError(null);
      if (token) void fetchAppealsOnly(token, next);
    },
    [fetchAppealsOnly, token]
  );

  async function runModerationMutation(
    key: string,
    context: Readonly<Record<string, string>>,
    fallbackError: string,
    work: (activeToken: string) => Promise<void>
  ): Promise<boolean> {
    if (!token || pendingKey !== null) return false;
    setActionError(null);
    setPendingKey(key);
    try {
      await work(token);
      await loadModerationQueues(token);
      if (onAfterMutation) await onAfterMutation(token);
      return true;
    } catch (err) {
      reportAdminError(err, context);
      setActionError(formatAdminError(err instanceof Error ? err : null, fallbackError));
      return false;
    } finally {
      setPendingKey(null);
    }
  }

  async function actionReportHandler(reportId: string, payload: ModerationActionPayload): Promise<boolean> {
    return runModerationMutation(
      `modAction:${reportId}:${payload.action}`,
      { action: "actionReport", reportId, moderationAction: payload.action },
      "Could not apply moderation action.",
      async (activeToken) => {
        await adminApi.actionReport(activeToken, reportId, payload);
      }
    );
  }

  async function hideReportHandler(reportId: string): Promise<boolean> {
    return runModerationMutation(
      `hide:${reportId}`,
      { action: "hideReportPost", reportId },
      "Could not hide reported content.",
      (activeToken) => adminApi.hideReportPost(activeToken, reportId)
    );
  }

  async function resolveAppealHandler(appealId: string, payload: AppealResolvePayload): Promise<boolean> {
    return runModerationMutation(
      `appealResolve:${appealId}:${payload.decision}`,
      { action: "resolveAppeal", appealId, decision: payload.decision },
      "Could not resolve moderation appeal.",
      async (activeToken) => {
        await adminApi.resolveAppeal(activeToken, appealId, payload);
      }
    );
  }

  const reports = useMemo(
    () => filterAndSortReports(rawReports, statusFilter, priorityFilter),
    [priorityFilter, rawReports, statusFilter]
  );

  const appeals = useMemo(
    () => filterAndSortAppeals(rawAppeals, appealStatusFilter),
    [appealStatusFilter, rawAppeals]
  );

  const openReportsCount = useMemo(
    () => reports.filter((rep) => isActiveModerationStatus(rep.status)).length,
    [reports]
  );

  const breachedReportsCount = useMemo(
    () => reports.filter((rep) => rep.sla_breached && isActiveModerationStatus(rep.status)).length,
    [reports]
  );

  return {
    reports,
    appeals,
    openReportsCount,
    breachedReportsCount,
    priorityFilter,
    statusFilter,
    appealStatusFilter,
    pendingKey,
    actionError,
    isLoadingModeration,
    setPriorityFilter: changePriorityFilter,
    setStatusFilter: changeStatusFilter,
    setAppealStatusFilter: changeAppealStatusFilter,
    loadModerationQueues,
    resetModeration,
    actionReportHandler,
    hideReportHandler,
    resolveAppealHandler,
  } as const;
}
