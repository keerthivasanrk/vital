"use client";

import { useState } from "react";
import type {
  NotificationDeliveryStatus,
  NotificationKillSwitchResult,
  NotificationMetricsSummary,
} from "@/lib/api";
import { formatUtcTimestamp } from "@/lib/moderationSla";

export interface NotificationOpsCardProps {
  readonly metrics: NotificationMetricsSummary | null;
  readonly lastKillSwitchResult: NotificationKillSwitchResult | null;
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onToggleKillSwitch: (enabled: boolean, note: string) => Promise<boolean>;
}

const BREAKDOWN_ROWS: ReadonlyArray<{
  readonly key: NotificationDeliveryStatus;
  readonly label: string;
  readonly tone?: "accent" | "warning" | "danger";
}> = [
  { key: "delivered", label: "Delivered", tone: "accent" },
  { key: "suppressed_quiet", label: "Suppressed · Quiet Hours" },
  { key: "suppressed_cap", label: "Suppressed · Daily Cap", tone: "warning" },
  { key: "suppressed_done", label: "Suppressed · Action Done" },
  { key: "suppressed_ignored", label: "Suppressed · Ignored Backoff" },
  { key: "suppressed_kill_switch", label: "Suppressed · Kill Switch", tone: "danger" },
];

function toneColor(tone?: "accent" | "warning" | "danger"): string | undefined {
  if (tone === "accent") return "var(--accent-text)";
  if (tone === "warning") return "var(--warning)";
  if (tone === "danger") return "var(--danger-text)";
  return undefined;
}

export function NotificationOpsCard({
  metrics,
  lastKillSwitchResult,
  pendingKey,
  isLoading,
  onToggleKillSwitch,
}: NotificationOpsCardProps) {
  const [auditNote, setAuditNote] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const isToggling = pendingKey === "notifKillSwitch";
  const killSwitchEnabled = metrics?.flags.notifications_global_kill_switch ?? false;

  async function handleToggle(nextEnabled: boolean) {
    const trimmed = auditNote.trim();
    if (trimmed.length < 3) {
      setValidationError("Enter an audit note (minimum 3 characters) before toggling.");
      return;
    }
    setValidationError(null);
    const ok = await onToggleKillSwitch(nextEnabled, trimmed);
    if (ok) {
      setAuditNote("");
    }
  }

  return (
    <section className="card stack-md" aria-labelledby="heading-notification-ops">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 id="heading-notification-ops" className="section-title">
          Notification Kill Switch &amp; Delivery Ops
        </h2>
        {metrics && (
          <span className={`badge ${killSwitchEnabled ? "badge-danger" : "badge-accent"}`}>
            {killSwitchEnabled ? "Paused (Kill Switch On)" : "Delivery Active"}
          </span>
        )}
      </div>

      {isLoading && !metrics ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Loading notification delivery metrics...
        </p>
      ) : !metrics ? (
        <p className="card-meta" style={{ margin: 0 }}>
          No notification metrics loaded.
        </p>
      ) : (
        <>
          <div className="preview-box stack-sm">
            <div className="cluster" style={{ justifyContent: "space-between" }}>
              <span className="field-label" style={{ marginBottom: 0 }}>
                Global Outbound Notification Kill Switch
              </span>
              <span className="card-meta">
                Provider: {metrics.push_provider} · Daily cap: {metrics.daily_cap_hard_limit}
              </span>
            </div>

            <div className="cluster">
              <span className={`badge ${metrics.flags.notifications_push_enabled ? "badge-accent" : "badge-warning"}`}>
                Push: {metrics.flags.notifications_push_enabled ? "ON" : "OFF"}
              </span>
              <span className={`badge ${metrics.flags.smart_hydration_reminders ? "badge-accent" : "badge"}`}>
                Hydration Reminders: {metrics.flags.smart_hydration_reminders ? "ON" : "OFF"}
              </span>
              <span className="badge">
                Devices: {metrics.registered_devices_count.toLocaleString()}
              </span>
            </div>

            <div>
              <label className="field-label" htmlFor="notif-kill-switch-note">
                Audit Note (required, min 3 chars)
              </label>
              <input
                id="notif-kill-switch-note"
                type="text"
                maxLength={500}
                className="input"
                aria-label="Notification kill switch audit note"
                placeholder="Reason for pausing or resuming delivery (min 3 chars)"
                value={auditNote}
                onChange={(e) => {
                  const next = e.target.value;
                  setAuditNote(next);
                  if (validationError && next.trim().length >= 3) {
                    setValidationError(null);
                  }
                }}
                disabled={isToggling}
              />
              {validationError && (
                <div role="alert" style={{ color: "var(--danger-text)", fontSize: "0.8125rem", marginTop: 4 }}>
                  {validationError}
                </div>
              )}
            </div>

            <div className="cluster" style={{ justifyContent: "space-between" }}>
              <button
                type="button"
                className={`btn ${killSwitchEnabled ? "btn-primary" : "btn-danger"}`}
                disabled={isToggling}
                onClick={() => void handleToggle(!killSwitchEnabled)}
              >
                {isToggling
                  ? "Updating..."
                  : killSwitchEnabled
                    ? "Resume Delivery"
                    : "Pause All Notifications"}
              </button>
              {lastKillSwitchResult && (
                <span className="card-meta">
                  Last toggled: {lastKillSwitchResult.enabled ? "Paused" : "Resumed"} ·{" "}
                  {formatUtcTimestamp(lastKillSwitchResult.updated_at)}
                </span>
              )}
            </div>
          </div>

          <ul className="kv-list" aria-label="Notification delivery and suppression metrics">
            <li className="kv-row">
              <span>Registered Push Devices</span>
              <span className="kv-value">{metrics.registered_devices_count.toLocaleString()}</span>
            </li>
            <li className="kv-row">
              <span>Total Notification Events</span>
              <span className="kv-value">{metrics.total_events.toLocaleString()}</span>
            </li>
            {BREAKDOWN_ROWS.map((row) => {
              const count = metrics.delivery_breakdown[row.key];
              return (
                <li key={row.key} className="kv-row">
                  <span>
                    {row.label} <span className="mono-id">({row.key})</span>
                  </span>
                  <span
                    className="kv-value"
                    style={count > 0 ? { color: toneColor(row.tone) } : undefined}
                  >
                    {count.toLocaleString()}
                  </span>
                </li>
              );
            })}
          </ul>

          {Object.keys(metrics.devices_by_platform).length > 0 && (
            <div className="cluster" aria-label="Registered devices by platform">
              {Object.entries(metrics.devices_by_platform).map(([platform, count]) => (
                <span key={platform} className="badge">
                  {platform}: {count.toLocaleString()}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
