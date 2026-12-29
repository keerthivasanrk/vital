"use client";

import { useEffect, useState } from "react";
import {
  USER_ROLE_OPTIONS,
  maskRef,
  type MaskedSecurityUser,
  type SuspendUserPayload,
  type UnlockUserPayload,
  type UpdateUserRolePayload,
  type UserRoleOption,
} from "@/lib/api";
import { formatUtcTimestamp } from "@/lib/moderationSla";

export interface UserRbacRowProps {
  readonly user: MaskedSecurityUser;
  readonly currentUserId: string;
  readonly pendingKey: string | null;
  readonly onUpdateRole: (userId: string, payload: UpdateUserRolePayload) => Promise<boolean>;
  readonly onToggleSuspension: (userId: string, payload: SuspendUserPayload) => Promise<boolean>;
  readonly onUnlockUser: (userId: string, payload?: UnlockUserPayload) => Promise<boolean>;
}

function isRoleOption(value: string): value is UserRoleOption {
  return (USER_ROLE_OPTIONS as readonly string[]).includes(value);
}

export function UserRbacRow({
  user,
  currentUserId,
  pendingKey,
  onUpdateRole,
  onToggleSuspension,
  onUnlockUser,
}: UserRbacRowProps) {
  const initialRole: UserRoleOption = isRoleOption(user.role) ? user.role : "user";
  const [selectedRole, setSelectedRole] = useState<UserRoleOption>(initialRole);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedRole(isRoleOption(user.role) ? user.role : "user");
  }, [user.role]);

  const isSelf = user.id === currentUserId;
  const isBusy =
    pendingKey === `secRole:${user.id}` ||
    pendingKey === `secSuspend:${user.id}` ||
    pendingKey === `secUnlock:${user.id}`;
  const isLockedOrFailed = user.locked_until !== null || user.failed_login_attempts > 0;

  async function handleRoleSubmit() {
    const trimmed = note.trim();
    if (trimmed.length < 3) {
      setNoteError("Enter an audit note (minimum 3 characters) before changing role.");
      return;
    }
    setNoteError(null);
    const ok = await onUpdateRole(user.id, { role: selectedRole, note: trimmed });
    if (ok) setNote("");
  }

  async function handleSuspensionSubmit() {
    const trimmed = note.trim();
    if (trimmed.length < 3) {
      setNoteError("Enter an audit reason (minimum 3 characters) before changing account status.");
      return;
    }
    setNoteError(null);
    const ok = await onToggleSuspension(user.id, {
      suspended: user.is_active,
      reason: trimmed,
    });
    if (ok) setNote("");
  }

  async function handleUnlockSubmit() {
    setNoteError(null);
    const trimmed = note.trim();
    const ok = await onUnlockUser(user.id, trimmed ? { note: trimmed } : undefined);
    if (ok) setNote("");
  }

  return (
    <article className="list-row stack-sm">
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <div>
          <strong>{user.display_name || "Unnamed User"}</strong>
          <span className="mono-id" style={{ marginLeft: 8 }}>
            {maskRef(user.id)}
          </span>
        </div>
        <div className="cluster">
          {isSelf && <span className="badge badge-accent">Current Admin</span>}
          <span className={`badge ${user.role === "admin" ? "badge-accent" : "badge-warning"}`}>
            {user.role}
          </span>
          <span className={`badge ${user.is_active ? "badge-accent" : "badge-danger"}`}>
            {user.is_active ? "Active" : "Suspended"}
          </span>
        </div>
      </div>

      <div className="card-meta">
        Email: {user.email_masked ?? "None"} · Phone: {user.phone_masked ?? "None"} · Auth:{" "}
        {user.auth_provider}
        {user.last_login_at ? ` · Last login: ${formatUtcTimestamp(user.last_login_at)}` : ""}
      </div>

      <div className="cluster">
        <span className={`badge ${user.two_factor_enabled ? "badge-accent" : ""}`}>
          {user.two_factor_enabled ? "2FA Enabled" : "2FA Off"}
        </span>
        <span className="badge">
          {user.passkeys_count} passkey{user.passkeys_count === 1 ? "" : "s"}
        </span>
        <span className="badge">
          {user.active_sessions_count} session{user.active_sessions_count === 1 ? "" : "s"}
        </span>
        {user.locked_until ? (
          <span className="badge badge-danger">
            Locked until {formatUtcTimestamp(user.locked_until)}
          </span>
        ) : user.failed_login_attempts > 0 ? (
          <span className="badge badge-warning">
            {user.failed_login_attempts} failed login attempt(s)
          </span>
        ) : null}
      </div>

      <div className="cluster" style={{ alignItems: "flex-end" }}>
        <div style={{ minWidth: 150 }}>
          <label className="field-label" htmlFor={`rbac-role-${user.id}`}>
            RBAC Role
          </label>
          <select
            id={`rbac-role-${user.id}`}
            className="input"
            value={selectedRole}
            onChange={(e) => {
              const next = e.target.value;
              if (isRoleOption(next)) setSelectedRole(next);
            }}
            disabled={isBusy}
          >
            {USER_ROLE_OPTIONS.map((roleOpt) => (
              <option key={roleOpt} value={roleOpt} disabled={isSelf && roleOpt !== "admin"}>
                {roleOpt}
              </option>
            ))}
          </select>
        </div>

        <div style={{ flex: "1 1 200px" }}>
          <label className="field-label" htmlFor={`rbac-note-${user.id}`}>
            Mandatory Audit Note / Reason (min 3 chars)
          </label>
          <input
            id={`rbac-note-${user.id}`}
            type="text"
            maxLength={500}
            className="input"
            placeholder="Audit reason (min 3 chars)"
            value={note}
            onChange={(e) => {
              const next = e.target.value;
              setNote(next);
              if (noteError && next.trim().length >= 3) setNoteError(null);
            }}
            disabled={isBusy}
          />
        </div>
      </div>

      {noteError && (
        <div role="alert" style={{ color: "var(--danger-text)", fontSize: "0.8125rem" }}>
          {noteError}
        </div>
      )}

      <div className="cluster">
        <button
          type="button"
          className="btn btn-primary"
          disabled={
            isBusy ||
            selectedRole === user.role ||
            (isSelf && selectedRole !== "admin")
          }
          onClick={() => void handleRoleSubmit()}
        >
          {pendingKey === `secRole:${user.id}` ? "Updating Role..." : "Update Role"}
        </button>

        <button
          type="button"
          className={`btn ${user.is_active ? "btn-danger" : "btn-primary"}`}
          disabled={isBusy || isSelf}
          onClick={() => void handleSuspensionSubmit()}
        >
          {pendingKey === `secSuspend:${user.id}`
            ? user.is_active
              ? "Suspending..."
              : "Reactivating..."
            : user.is_active
              ? "Suspend Account"
              : "Reactivate Account"}
        </button>

        {isLockedOrFailed && (
          <button
            type="button"
            className="btn"
            disabled={isBusy}
            onClick={() => void handleUnlockSubmit()}
          >
            {pendingKey === `secUnlock:${user.id}` ? "Unlocking..." : "Unlock Lockout"}
          </button>
        )}

        {isSelf && (
          <span className="card-meta">Self-demotion &amp; self-suspension disabled</span>
        )}
      </div>
    </article>
  );
}
