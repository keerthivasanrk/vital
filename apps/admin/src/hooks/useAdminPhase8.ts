"use client";

import { useCallback, useRef, useState } from "react";
import {
  adminApi,
  type CoachReviewFilter,
  type CoachReviewPayload,
  type EnrollmentRefundPayload,
  type EnrollmentRefundResult,
  type OfferModeratePayload,
  type PayoutActionPayload,
} from "@/lib/api";
import { reportAdminError } from "@/lib/telemetry";
import {
  EMPTY_PHASE8_WORKSPACE,
  fetchPhase8Workspace,
  formatAdminError,
  type Phase8WorkspaceData,
} from "./adminDashboardTypes";

export interface UseAdminPhase8Options {
  readonly token: string | null;
  readonly isAdmin: boolean;
  readonly onAfterMutation?: (activeToken: string) => Promise<void>;
}

function triggerCsvDownload(filename: string, csvText: string): void {
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useAdminPhase8({ token, isAdmin, onAfterMutation }: UseAdminPhase8Options) {
  const [workspace, setWorkspace] = useState<Phase8WorkspaceData>(EMPTY_PHASE8_WORKSPACE);
  const [coachFilter, setCoachFilter] = useState<CoachReviewFilter>("all");
  const [lastRefundResult, setLastRefundResult] = useState<EnrollmentRefundResult | null>(null);
  const [phase8PendingKey, setPhase8PendingKey] = useState<string | null>(null);
  const [phase8Error, setPhase8Error] = useState<string | null>(null);
  const [isLoadingPhase8, setIsLoadingPhase8] = useState(false);

  const loadSeqRef = useRef(0);
  const coachSeqRef = useRef(0);

  const resetPhase8 = useCallback(() => {
    loadSeqRef.current += 1;
    coachSeqRef.current += 1;
    setWorkspace(EMPTY_PHASE8_WORKSPACE);
    setCoachFilter("all");
    setLastRefundResult(null);
    setPhase8PendingKey(null);
    setPhase8Error(null);
    setIsLoadingPhase8(false);
  }, []);

  const loadPhase8Data = useCallback(
    async (activeToken: string, role: string, filterOverride?: CoachReviewFilter) => {
      if (role !== "admin") {
        setWorkspace(EMPTY_PHASE8_WORKSPACE);
        setPhase8Error(null);
        setIsLoadingPhase8(false);
        return;
      }
      const seq = loadSeqRef.current + 1;
      loadSeqRef.current = seq;
      setPhase8Error(null);
      setIsLoadingPhase8(true);
      try {
        const next = await fetchPhase8Workspace(activeToken, filterOverride ?? coachFilter);
        if (loadSeqRef.current === seq) {
          setWorkspace(next);
        }
      } catch (err) {
        if (loadSeqRef.current !== seq) return;
        reportAdminError(err, { action: "loadPhase8Data", role });
        setPhase8Error(
          formatAdminError(
            err instanceof Error ? err : null,
            "Failed to load coach KYC and commerce operations."
          )
        );
      } finally {
        if (loadSeqRef.current === seq) {
          setIsLoadingPhase8(false);
        }
      }
    },
    [coachFilter]
  );

  const handleCoachFilterChange = useCallback(
    (nextFilter: CoachReviewFilter) => {
      setCoachFilter(nextFilter);
      setPhase8Error(null);
      if (!token || !isAdmin) return;
      const seq = coachSeqRef.current + 1;
      coachSeqRef.current = seq;
      setIsLoadingPhase8(true);
      void adminApi
        .listCoachesForReview(
          token,
          nextFilter === "all" ? { limit: 100 } : { verification_status: nextFilter, limit: 100 }
        )
        .then((coaches) => {
          if (coachSeqRef.current === seq) {
            setWorkspace((prev) => ({ ...prev, coaches }));
          }
        })
        .catch((err: unknown) => {
          if (coachSeqRef.current !== seq) return;
          reportAdminError(err, { action: "listCoachesForReview", filter: nextFilter });
          setPhase8Error(
            formatAdminError(err instanceof Error ? err : null, "Failed to filter coach KYC queue.")
          );
        })
        .finally(() => {
          if (coachSeqRef.current === seq) setIsLoadingPhase8(false);
        });
    },
    [isAdmin, token]
  );

  async function runPhase8Mutation(
    key: string,
    context: Readonly<Record<string, string>>,
    fallbackError: string,
    work: (activeToken: string) => Promise<void>
  ): Promise<boolean> {
    if (!token || !isAdmin || phase8PendingKey !== null) return false;
    setPhase8Error(null);
    setPhase8PendingKey(key);
    try {
      await work(token);
      await loadPhase8Data(token, "admin");
      if (onAfterMutation) await onAfterMutation(token);
      return true;
    } catch (err) {
      reportAdminError(err, context);
      setPhase8Error(formatAdminError(err instanceof Error ? err : null, fallbackError));
      return false;
    } finally {
      setPhase8PendingKey(null);
    }
  }

  async function handleReviewCoach(coachId: string, payload: CoachReviewPayload): Promise<boolean> {
    return runPhase8Mutation(
      `coachReview:${coachId}:${payload.decision}`,
      { action: "reviewCoachKyc", coachId, decision: payload.decision },
      "Could not submit coach KYC review.",
      async (activeToken) => {
        await adminApi.reviewCoachKyc(activeToken, coachId, payload);
      }
    );
  }

  async function handleModerateOffer(
    offerId: string,
    payload: OfferModeratePayload
  ): Promise<boolean> {
    return runPhase8Mutation(
      `offerMod:${offerId}:${payload.moderation_status}`,
      { action: "moderateOffer", offerId, moderationStatus: payload.moderation_status },
      "Could not update offer moderation status.",
      async (activeToken) => {
        await adminApi.moderateOffer(activeToken, offerId, payload);
      }
    );
  }

  async function handleActionPayout(
    payoutId: string,
    payload: PayoutActionPayload
  ): Promise<boolean> {
    return runPhase8Mutation(
      `payout:${payoutId}:${payload.action}`,
      { action: "actionPayout", payoutId, payoutAction: payload.action },
      "Could not update payout status.",
      async (activeToken) => {
        await adminApi.actionPayout(activeToken, payoutId, payload);
      }
    );
  }

  async function handleRefundEnrollment(
    enrollmentId: string,
    payload: EnrollmentRefundPayload
  ): Promise<boolean> {
    return runPhase8Mutation(
      `refund:${enrollmentId}`,
      { action: "refundEnrollment", enrollmentId },
      "Could not process enrollment refund.",
      async (activeToken) => {
        const result = await adminApi.refundEnrollment(activeToken, enrollmentId, payload);
        setLastRefundResult(result);
      }
    );
  }

  async function handleExportCsv(kind: "ledger" | "payouts"): Promise<boolean> {
    if (!token || !isAdmin || phase8PendingKey !== null) return false;
    const key = kind === "ledger" ? "exportLedgerCsv" : "exportPayoutsCsv";
    setPhase8Error(null);
    setPhase8PendingKey(key);
    try {
      const csvText =
        kind === "ledger"
          ? await adminApi.exportLedgerCsvText(token)
          : await adminApi.exportPayoutsCsvText(token);
      triggerCsvDownload(kind === "ledger" ? "vital-ledger.csv" : "vital-payouts.csv", csvText);
      return true;
    } catch (err) {
      reportAdminError(err, { action: key });
      setPhase8Error(
        formatAdminError(err instanceof Error ? err : null, `Could not export ${kind} CSV.`)
      );
      return false;
    } finally {
      setPhase8PendingKey(null);
    }
  }

  return {
    ...workspace,
    coachFilter,
    lastRefundResult,
    phase8PendingKey,
    phase8Error,
    isLoadingPhase8,
    loadPhase8Data,
    resetPhase8,
    handleCoachFilterChange,
    handleReviewCoach,
    handleModerateOffer,
    handleActionPayout,
    handleRefundEnrollment,
    handleExportLedgerCsv: () => handleExportCsv("ledger"),
    handleExportPayoutsCsv: () => handleExportCsv("payouts"),
  } as const;
}

export type UseAdminPhase8Result = ReturnType<typeof useAdminPhase8>;
