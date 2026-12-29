"use client";

import type { UseAdminPhase9Result } from "@/hooks/useAdminPhase9";
import { AuditLogCard } from "./AuditLogCard";
import { SecurityComplianceCard } from "./SecurityComplianceCard";
import { UserRbacLookupCard } from "./UserRbacLookupCard";

export interface Phase9SecuritySectionProps {
  readonly isAdmin: boolean;
  readonly currentUserId: string;
  readonly isLoading: boolean;
  readonly pendingKey: string | null;
  readonly phase9: UseAdminPhase9Result;
}

export function Phase9SecuritySection({
  isAdmin,
  currentUserId,
  isLoading,
  pendingKey,
  phase9,
}: Phase9SecuritySectionProps) {
  const effectiveLoading = isLoading || phase9.isLoadingPhase9;

  return (
    <section aria-label="Security Compliance, RBAC Controls, and Audit Logs">
      {phase9.phase9Error && (
        <div className="card alert-error" role="alert" style={{ marginTop: 16, marginBottom: 0 }}>
          <span className="alert-title">Security Operations Error:</span>
          <span>{phase9.phase9Error}</span>
        </div>
      )}

      {phase9.lastUserMutationMessage && (
        <div
          className="card"
          role="status"
          style={{ marginTop: 16, marginBottom: 0, borderColor: "var(--accent)" }}
        >
          <span className="alert-title">Security Action Recorded:</span>
          <span>{phase9.lastUserMutationMessage}</span>
        </div>
      )}

      <div className="moderation-grid">
        {isAdmin && (
          <SecurityComplianceCard
            summary={phase9.complianceSummary}
            isLoading={effectiveLoading}
          />
        )}

        <AuditLogCard
          logs={phase9.auditLogs}
          total={phase9.auditLogsTotal}
          actionFilter={phase9.auditActionFilter}
          targetTypeFilter={phase9.auditTargetTypeFilter}
          isLoading={effectiveLoading}
          onFilter={phase9.handleFilterAuditLogs}
        />

        {isAdmin && (
          <UserRbacLookupCard
            users={phase9.maskedUsers}
            total={phase9.maskedUsersTotal}
            currentUserId={currentUserId}
            searchQuery={phase9.userSearchQuery}
            roleFilter={phase9.userRoleFilter}
            pendingKey={pendingKey}
            isLoading={effectiveLoading}
            onSearch={phase9.handleSearchUsers}
            onUpdateRole={phase9.handleUpdateUserRole}
            onToggleSuspension={phase9.handleToggleUserSuspension}
            onUnlockUser={phase9.handleUnlockUser}
          />
        )}
      </div>
    </section>
  );
}
