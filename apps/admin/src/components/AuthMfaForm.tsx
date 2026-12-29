"use client";

import { useState, type FormEvent } from "react";
import type { PendingMfaChallenge } from "@/lib/api";

export interface AuthMfaFormProps {
  readonly challenge: PendingMfaChallenge;
  readonly isAuthenticating: boolean;
  readonly onSubmitMfa: (code: string) => Promise<void>;
  readonly onCancelMfa: () => void;
}

export function AuthMfaForm({
  challenge,
  isAuthenticating,
  onSubmitMfa,
  onCancelMfa,
}: AuthMfaFormProps) {
  const [mfaCode, setMfaCode] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = mfaCode.trim();
    if (trimmed.length < 4) {
      return;
    }
    await onSubmitMfa(trimmed);
    setMfaCode("");
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="stack-sm">
      <div className="preview-box cluster" style={{ justifyContent: "space-between" }}>
        <div>
          <strong style={{ fontSize: "0.875rem" }}>Two-Factor Authentication Required</strong>
          <div className="card-meta">
            Enter your 6-digit TOTP authenticator code or a backup recovery code ({challenge.factors.join(", ")}).
          </div>
        </div>
        <span className="badge badge-warning">2FA Challenge</span>
      </div>

      <div className="cluster" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 260px" }}>
          <label className="field-label" htmlFor="admin-login-mfa-code">
            6-Digit TOTP or Backup Code
          </label>
          <input
            id="admin-login-mfa-code"
            aria-label="6-Digit TOTP or Backup Code"
            type="text"
            autoComplete="one-time-code"
            required
            maxLength={32}
            className="input"
            placeholder="123456 or ABCD-2345"
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            disabled={isAuthenticating}
          />
        </div>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={isAuthenticating || mfaCode.trim().length < 4}
        >
          {isAuthenticating ? "Verifying 2FA..." : "Verify & Sign In"}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setMfaCode("");
            onCancelMfa();
          }}
          disabled={isAuthenticating}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
