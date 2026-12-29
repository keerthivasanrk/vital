"use client";

import { useState, type FormEvent } from "react";
import {
  USER_ROLE_OPTIONS,
  type MaskedSecurityUser,
  type SuspendUserPayload,
  type UnlockUserPayload,
  type UpdateUserRolePayload,
} from "@/lib/api";
import { UserRbacRow } from "./UserRbacRow";

export interface UserRbacLookupCardProps {
  readonly users: readonly MaskedSecurityUser[];
  readonly total: number;
  readonly currentUserId: string;
  readonly searchQuery: string;
  readonly roleFilter: string;
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onSearch: (query: string, roleFilter: string) => void;
  readonly onUpdateRole: (userId: string, payload: UpdateUserRolePayload) => Promise<boolean>;
  readonly onToggleSuspension: (userId: string, payload: SuspendUserPayload) => Promise<boolean>;
  readonly onUnlockUser: (userId: string, payload?: UnlockUserPayload) => Promise<boolean>;
}

export function UserRbacLookupCard({
  users,
  total,
  currentUserId,
  searchQuery,
  roleFilter,
  pendingKey,
  isLoading,
  onSearch,
  onUpdateRole,
  onToggleSuspension,
  onUnlockUser,
}: UserRbacLookupCardProps) {
  const [queryInput, setQueryInput] = useState(searchQuery);
  const [roleInput, setRoleInput] = useState(roleFilter || "all");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(queryInput.trim(), roleInput);
  }

  function handleReset() {
    setQueryInput("");
    setRoleInput("all");
    onSearch("", "all");
  }

  return (
    <section className="card stack-md" aria-labelledby="heading-user-rbac-lookup">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 id="heading-user-rbac-lookup" className="section-title">
          Masked User Lookup &amp; RBAC Controls
        </h2>
        <span className="card-meta">
          {users.length} shown ({total} total)
        </span>
      </div>

      <form onSubmit={handleSubmit} className="cluster" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 200px" }}>
          <label className="field-label" htmlFor="rbac-user-search">
            Lookup Query
          </label>
          <input
            id="rbac-user-search"
            type="text"
            maxLength={120}
            className="input"
            placeholder="Name, email, phone, or user ID"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            disabled={isLoading}
          />
        </div>

        <div style={{ minWidth: 150 }}>
          <label className="field-label" htmlFor="rbac-role-filter">
            Role Filter
          </label>
          <select
            id="rbac-role-filter"
            className="input"
            value={roleInput}
            onChange={(e) => setRoleInput(e.target.value)}
            disabled={isLoading}
          >
            <option value="all">All Roles</option>
            {USER_ROLE_OPTIONS.map((roleOpt) => (
              <option key={roleOpt} value={roleOpt}>
                {roleOpt}
              </option>
            ))}
          </select>
        </div>

        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          {isLoading ? "Searching..." : "Search"}
        </button>
        <button
          type="button"
          className="btn"
          onClick={handleReset}
          disabled={isLoading || (!queryInput && roleInput === "all" && !searchQuery && roleFilter === "all")}
        >
          Reset
        </button>
      </form>

      {isLoading && users.length === 0 ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Loading masked user records...
        </p>
      ) : users.length === 0 ? (
        <p className="card-meta" style={{ margin: 0 }}>
          No users match the current lookup criteria.
        </p>
      ) : (
        <div className="stack-sm">
          {users.map((user) => (
            <UserRbacRow
              key={user.id}
              user={user}
              currentUserId={currentUserId}
              pendingKey={pendingKey}
              onUpdateRole={onUpdateRole}
              onToggleSuspension={onToggleSuspension}
              onUnlockUser={onUnlockUser}
            />
          ))}
        </div>
      )}
    </section>
  );
}
