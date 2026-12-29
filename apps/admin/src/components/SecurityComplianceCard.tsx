"use client";

import type { SecurityComplianceSummary } from "@/lib/api";

export interface SecurityComplianceCardProps {
  readonly summary: SecurityComplianceSummary | null;
  readonly isLoading: boolean;
}

function ControlBadge({
  label,
  active,
  activeLabel = "Active",
  inactiveLabel = "Disabled",
  invertWarning = false,
}: {
  readonly label: string;
  readonly active: boolean;
  readonly activeLabel?: string;
  readonly inactiveLabel?: string;
  readonly invertWarning?: boolean;
}) {
  const badgeClass = invertWarning
    ? active
      ? "badge badge-warning"
      : "badge badge-accent"
    : active
      ? "badge badge-accent"
      : "badge badge-danger";
  return (
    <span className={badgeClass}>
      {label}: {active ? activeLabel : inactiveLabel}
    </span>
  );
}

export function SecurityComplianceCard({ summary, isLoading }: SecurityComplianceCardProps) {
  const mfaPct =
    summary && summary.total_users > 0
      ? Math.round((summary.users_with_2fa / summary.total_users) * 100)
      : 0;

  return (
    <section className="card stack-md" aria-labelledby="heading-security-compliance">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 id="heading-security-compliance" className="section-title">
          OWASP ASVS 5.0 / MASVS v2 Compliance Posture
        </h2>
        <span className="badge">
          {summary ? `Provider: ${summary.auth_provider}` : "Security Posture"}
        </span>
      </div>

      {isLoading && !summary ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Loading security compliance telemetry...
        </p>
      ) : !summary ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Compliance telemetry unavailable.
        </p>
      ) : (
        <>
          <div
            className="preview-box stack-sm"
            role="status"
            aria-label="External penetration testing status"
            style={{
              borderColor: summary.pending_external_pentest ? "var(--warning)" : "var(--accent)",
            }}
          >
            <div className="cluster" style={{ justifyContent: "space-between" }}>
              <strong style={{ fontSize: "0.875rem" }}>
                {summary.pending_external_pentest
                  ? "Pending External Penetration Test"
                  : "External Penetration Test Verified"}
              </strong>
              <span
                className={`badge ${
                  summary.pending_external_pentest ? "badge-warning" : "badge-accent"
                }`}
              >
                {summary.pending_external_pentest ? "GA Pre-Release Gate" : "Signed Off"}
              </span>
            </div>
            <p className="card-meta" style={{ margin: 0 }}>
              {summary.pentest_status_notice}
            </p>
          </div>

          <div className="cluster" aria-label="Security control flags">
            <span className="badge">Auth Provider: {summary.auth_provider}</span>
            <ControlBadge label="Rate Limiter" active={summary.rate_limit_enabled} />
            <ControlBadge label="Security Headers & CSP" active={summary.security_headers_enabled} />
            <ControlBadge label="HKDF Field Encryption" active={summary.field_encryption_active} />
            <ControlBadge
              label="WS Query Token"
              active={summary.allow_ws_query_token}
              activeLabel="Allowed (Dev Compat)"
              inactiveLabel="Header-Only"
              invertWarning
            />
            <ControlBadge
              label="Admin 2FA"
              active={summary.require_admin_2fa}
              activeLabel="Required"
              inactiveLabel="Optional"
            />
          </div>

          <ul className="kv-list" aria-label="Security and DPDP counters">
            <li className="kv-row">
              <span>2FA Adoption</span>
              <span className="kv-value">
                {summary.users_with_2fa} / {summary.total_users} ({mfaPct}%)
              </span>
            </li>
            <li className="kv-row">
              <span>Registered Passkeys (WebAuthn)</span>
              <span className="kv-value">{summary.passkeys_registered}</span>
            </li>
            <li className="kv-row">
              <span>Active Refresh Sessions</span>
              <span className="kv-value">{summary.active_sessions_count}</span>
            </li>
            <li className="kv-row">
              <span>DPDP Erasure Jobs (Scheduled / Completed)</span>
              <span className="kv-value">
                {summary.scheduled_deletions} scheduled · {summary.completed_deletions} completed
              </span>
            </li>
            <li className="kv-row">
              <span>Recorded Audit Log Events</span>
              <span className="kv-value">{summary.audit_logs_total}</span>
            </li>
          </ul>
        </>
      )}
    </section>
  );
}
