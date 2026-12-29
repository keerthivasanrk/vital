"use client";

import { useCallback, useRef, useState, type MutableRefObject } from "react";
import {
  adminApi,
  type AuditLogQuery,
  type MaskedUsersQuery,
  type SuspendUserPayload,
  type UnlockUserPayload,
  type UpdateUserRolePayload,
} from "@/lib/api";
import { reportAdminError } from "@/lib/telemetry";
import {
  EMPTY_PHASE9_WORKSPACE,
  fetchPhase9Workspace,
  formatAdminError,
  type Phase9WorkspaceData,
} from "./adminDashboardTypes";

export interface UseAdminPhase9Options {
  readonly token: string | null;
  readonly isAdmin: boolean;
  readonly onAfterMutation?: (activeToken: string) => Promise<void>;
}

const buildAuditQuery = (action: string, targetType: string): AuditLogQuery => ({
  ...(action.trim() ? { action: action.trim() } : {}),
  ...(targetType.trim() ? { target_type: targetType.trim() } : {}),
  limit: 50,
});

const buildUsersQuery = (query: string, roleFilter: string): MaskedUsersQuery => ({
  ...(query.trim() ? { query: query.trim() } : {}),
  ...(roleFilter && roleFilter !== "all" ? { role: roleFilter } : {}),
  limit: 50,
});

export function useAdminPhase9({ token, isAdmin, onAfterMutation }: UseAdminPhase9Options) {
  const [workspace, setWorkspace] = useState<Phase9WorkspaceData>(EMPTY_PHASE9_WORKSPACE);
  const [auditActionFilter, setAuditActionFilter] = useState("");
  const [auditTargetTypeFilter, setAuditTargetTypeFilter] = useState("");
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [lastUserMutationMessage, setLastUserMutationMessage] = useState<string | null>(null);
  const [phase9PendingKey, setPhase9PendingKey] = useState<string | null>(null);
  const [phase9Error, setPhase9Error] = useState<string | null>(null);
  const [isLoadingPhase9, setIsLoadingPhase9] = useState(false);

  const loadSeqRef = useRef(0);
  const auditSeqRef = useRef(0);
  const usersSeqRef = useRef(0);

  const resetPhase9 = useCallback(() => {
    loadSeqRef.current += 1;
    auditSeqRef.current += 1;
    usersSeqRef.current += 1;
    setWorkspace(EMPTY_PHASE9_WORKSPACE);
    setAuditActionFilter("");
    setAuditTargetTypeFilter("");
    setUserSearchQuery("");
    setUserRoleFilter("all");
    setLastUserMutationMessage(null);
    setPhase9PendingKey(null);
    setPhase9Error(null);
    setIsLoadingPhase9(false);
  }, []);

  const loadPhase9Data = useCallback(
    async (activeToken: string, role: string) => {
      if (role !== "admin" && role !== "moderator") {
        setWorkspace(EMPTY_PHASE9_WORKSPACE);
        setPhase9Error(null);
        setIsLoadingPhase9(false);
        return;
      }
      const seq = ++loadSeqRef.current;
      setPhase9Error(null);
      setIsLoadingPhase9(true);
      try {
        const next = await fetchPhase9Workspace(
          activeToken,
          role,
          buildAuditQuery(auditActionFilter, auditTargetTypeFilter),
          buildUsersQuery(userSearchQuery, userRoleFilter)
        );
        if (loadSeqRef.current === seq) setWorkspace(next);
      } catch (err) {
        if (loadSeqRef.current !== seq) return;
        reportAdminError(err, { action: "loadPhase9Data", role });
        setPhase9Error(
          formatAdminError(err instanceof Error ? err : null, "Failed to load security audit & RBAC operations.")
        );
      } finally {
        if (loadSeqRef.current === seq) setIsLoadingPhase9(false);
      }
    },
    [auditActionFilter, auditTargetTypeFilter, userRoleFilter, userSearchQuery]
  );

  const runSeqFilter = useCallback(
    (
      seqRef: MutableRefObject<number>,
      actionTag: string,
      fallbackMsg: string,
      fetchWork: () => Promise<Partial<Phase9WorkspaceData>>
    ) => {
      const seq = ++seqRef.current;
      setPhase9Error(null);
      setIsLoadingPhase9(true);
      void fetchWork()
        .then((patch) => {
          if (seqRef.current === seq) setWorkspace((prev) => ({ ...prev, ...patch }));
        })
        .catch((err: unknown) => {
          if (seqRef.current !== seq) return;
          reportAdminError(err, { action: actionTag });
          setPhase9Error(formatAdminError(err instanceof Error ? err : null, fallbackMsg));
        })
        .finally(() => {
          if (seqRef.current === seq) setIsLoadingPhase9(false);
        });
    },
    []
  );

  const handleFilterAuditLogs = useCallback(
    (nextAction: string, nextTargetType: string) => {
      setAuditActionFilter(nextAction);
      setAuditTargetTypeFilter(nextTargetType);
      if (!token) return;
      runSeqFilter(auditSeqRef, "listSecurityAuditLogs", "Failed to filter security audit logs.", async () => {
        const resp = await adminApi.listSecurityAuditLogs(token, buildAuditQuery(nextAction, nextTargetType));
        return { auditLogs: resp.items, auditLogsTotal: resp.total };
      });
    },
    [runSeqFilter, token]
  );

  const handleSearchUsers = useCallback(
    (nextQuery: string, nextRoleFilter: string) => {
      setUserSearchQuery(nextQuery);
      setUserRoleFilter(nextRoleFilter);
      if (!token || !isAdmin) return;
      runSeqFilter(usersSeqRef, "listMaskedSecurityUsers", "Failed to search security users.", async () => {
        const resp = await adminApi.listMaskedSecurityUsers(token, buildUsersQuery(nextQuery, nextRoleFilter));
        return { maskedUsers: resp.items, maskedUsersTotal: resp.total };
      });
    },
    [isAdmin, runSeqFilter, token]
  );

  async function runUserMutation(
    pendingKey: string,
    actionName: string,
    fallbackError: string,
    work: (activeToken: string) => Promise<string>
  ): Promise<boolean> {
    if (!token || !isAdmin || phase9PendingKey !== null) return false;
    setPhase9Error(null);
    setLastUserMutationMessage(null);
    setPhase9PendingKey(pendingKey);
    try {
      const message = await work(token);
      setLastUserMutationMessage(message);
      await loadPhase9Data(token, "admin");
      if (onAfterMutation) await onAfterMutation(token);
      return true;
    } catch (err) {
      reportAdminError(err, { action: actionName });
      setPhase9Error(formatAdminError(err instanceof Error ? err : null, fallbackError));
      return false;
    } finally {
      setPhase9PendingKey(null);
    }
  }

  async function handleUpdateUserRole(userId: string, payload: UpdateUserRolePayload): Promise<boolean> {
    return runUserMutation(`secRole:${userId}`, "updateSecurityUserRole", "Could not update user RBAC role.", async (t) => {
      const res = await adminApi.updateSecurityUserRole(t, userId, payload);
      return `Role updated from ${res.previous_role} to ${res.role}.`;
    });
  }

  async function handleToggleUserSuspension(userId: string, payload: SuspendUserPayload): Promise<boolean> {
    return runUserMutation(`secSuspend:${userId}`, "suspendSecurityUser", "Could not update user suspension status.", async (t) => {
      const res = await adminApi.suspendSecurityUser(t, userId, payload);
      return res.suspended
        ? `Account suspended (${res.revoked_sessions} session(s) revoked).`
        : "Account reactivated.";
    });
  }

  async function handleUnlockUser(userId: string, payload?: UnlockUserPayload): Promise<boolean> {
    return runUserMutation(`secUnlock:${userId}`, "unlockSecurityUser", "Could not unlock user account.", async (t) => {
      await adminApi.unlockSecurityUser(t, userId, payload);
      return "Brute-force login lockout cleared.";
    });
  }

  return {
    ...workspace,
    auditActionFilter,
    auditTargetTypeFilter,
    userSearchQuery,
    userRoleFilter,
    lastUserMutationMessage,
    phase9PendingKey,
    phase9Error,
    isLoadingPhase9,
    loadPhase9Data,
    resetPhase9,
    handleFilterAuditLogs,
    handleSearchUsers,
    handleUpdateUserRole,
    handleToggleUserSuspension,
    handleUnlockUser,
  } as const;
}

export type UseAdminPhase9Result = ReturnType<typeof useAdminPhase9>;
