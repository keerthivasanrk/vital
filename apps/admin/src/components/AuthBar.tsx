"use client";

import { useState, type FormEvent } from "react";
import type { AdminSessionUser, PendingMfaChallenge } from "@/lib/api";
import { AuthMfaForm } from "./AuthMfaForm";

export type AuthMode = "password" | "jwt";

export interface AuthBarProps {
  readonly sessionUser: AdminSessionUser | null;
  readonly mfaChallenge: PendingMfaChallenge | null;
  readonly isAuthenticating: boolean;
  readonly isRefreshing: boolean;
  readonly onLoginPassword: (email: string, password: string) => Promise<void>;
  readonly onSubmitMfa: (code: string) => Promise<void>;
  readonly onCancelMfa: () => void;
  readonly onConnectJwt: (jwt: string) => Promise<void>;
  readonly onRefresh: () => Promise<void>;
  readonly onSignOut: () => void;
}

export function AuthBar({
  sessionUser,
  mfaChallenge,
  isAuthenticating,
  isRefreshing,
  onLoginPassword,
  onSubmitMfa,
  onCancelMfa,
  onConnectJwt,
  onRefresh,
  onSignOut,
}: AuthBarProps) {
  const [authMode, setAuthMode] = useState<AuthMode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [jwtInput, setJwtInput] = useState("");

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      return;
    }
    await onLoginPassword(email.trim(), password);
    setPassword("");
  }

  async function handleJwtSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!jwtInput.trim()) {
      return;
    }
    await onConnectJwt(jwtInput.trim());
    setJwtInput("");
  }

  if (sessionUser) {
    return (
      <div className="card" style={{ minWidth: 280 }}>
        <div className="cluster" style={{ justifyContent: "space-between", gap: 12 }}>
          <div className="stack-sm" style={{ gap: 2 }}>
            <div className="cluster">
              <strong>{sessionUser.display_name || sessionUser.email || sessionUser.id}</strong>
              <span
                className={`badge ${sessionUser.role === "admin" ? "badge-accent" : "badge-warning"}`}
                data-testid="active-role-badge"
              >
                Role: {sessionUser.role}
              </span>
            </div>
            {sessionUser.email && (
              <span className="card-meta">{sessionUser.email}</span>
            )}
          </div>
          <div className="cluster">
            <button
              type="button"
              className="btn"
              onClick={() => void onRefresh()}
              disabled={isRefreshing}
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={onSignOut}
              disabled={isRefreshing}
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="card" aria-label="Operations Sign In" style={{ marginBottom: 24 }}>
      <div className="card-header">
        <div>
          <h2 className="section-title">Authenticate Session</h2>
          <p className="page-subtitle">
            Sign in with your VITAL admin or moderator credentials, or paste a Bearer JWT for local tooling.
          </p>
        </div>
        <div className="cluster" role="tablist" aria-label="Authentication method">
          <button
            type="button"
            role="tab"
            aria-selected={authMode === "password"}
            className={`btn ${authMode === "password" ? "btn-primary" : ""}`}
            onClick={() => setAuthMode("password")}
            disabled={isAuthenticating}
          >
            Email &amp; Password
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={authMode === "jwt"}
            className={`btn ${authMode === "jwt" ? "btn-primary" : ""}`}
            onClick={() => {
              setAuthMode("jwt");
              if (mfaChallenge) onCancelMfa();
            }}
            disabled={isAuthenticating}
          >
            Bearer JWT
          </button>
        </div>
      </div>

      {authMode === "password" ? (
        mfaChallenge ? (
          <AuthMfaForm
            challenge={mfaChallenge}
            isAuthenticating={isAuthenticating}
            onSubmitMfa={onSubmitMfa}
            onCancelMfa={onCancelMfa}
          />
        ) : (
          <form onSubmit={(e) => void handlePasswordSubmit(e)} className="grid-kpi" style={{ marginBottom: 0 }}>
            <div>
              <label className="field-label" htmlFor="admin-login-email">
                Work Email
              </label>
              <input
                id="admin-login-email"
                aria-label="Work Email"
                type="email"
                autoComplete="username"
                required
                className="input"
                placeholder="ops@vital.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isAuthenticating}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="admin-login-password">
                Password
              </label>
              <input
                id="admin-login-password"
                aria-label="Password"
                type="password"
                autoComplete="current-password"
                required
                className="input"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isAuthenticating}
              />
            </div>
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isAuthenticating || !email.trim() || !password}
                style={{ width: "100%" }}
              >
                {isAuthenticating ? "Signing In..." : "Sign In"}
              </button>
            </div>
          </form>
        )
      ) : (
        <form onSubmit={(e) => void handleJwtSubmit(e)} className="cluster" style={{ alignItems: "flex-end" }}>
          <div style={{ flex: "1 1 320px" }}>
            <label className="field-label" htmlFor="admin-bearer-jwt">
              Admin or Moderator Bearer JWT
            </label>
            <input
              id="admin-bearer-jwt"
              aria-label="Admin or Moderator Bearer JWT"
              type="password"
              autoComplete="off"
              required
              className="input"
              placeholder="eyJhbGciOi..."
              value={jwtInput}
              onChange={(e) => setJwtInput(e.target.value)}
              disabled={isAuthenticating}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isAuthenticating || !jwtInput.trim()}
          >
            {isAuthenticating ? "Connecting..." : "Load Dashboard"}
          </button>
        </form>
      )}
    </section>
  );
}
