"use client";

import { useCallback, useState, type MutableRefObject } from "react";
import {
  completeAdminMfaLogin,
  loginWithPasswordOrMfa,
  type PendingMfaChallenge,
} from "@/lib/api";
import { reportAdminError } from "@/lib/telemetry";
import { formatAdminError } from "./adminDashboardTypes";

export interface UseAdminAuthMfaOptions {
  readonly sessionSeqRef: MutableRefObject<number>;
  readonly onEstablishJwt: (accessToken: string) => Promise<void>;
  readonly onSetAuthenticating: (next: boolean) => void;
  readonly onSetError: (next: string | null) => void;
}

export function useAdminAuthMfa({
  sessionSeqRef,
  onEstablishJwt,
  onSetAuthenticating,
  onSetError,
}: UseAdminAuthMfaOptions) {
  const [mfaChallenge, setMfaChallenge] = useState<PendingMfaChallenge | null>(null);

  const clearMfaChallenge = useCallback(() => {
    setMfaChallenge(null);
  }, []);

  const handleLoginWithPassword = useCallback(
    async (email: string, password: string) => {
      const nextSeq = ++sessionSeqRef.current;
      onSetAuthenticating(true);
      onSetError(null);
      setMfaChallenge(null);
      try {
        const outcome = await loginWithPasswordOrMfa(email, password);
        if (sessionSeqRef.current !== nextSeq) return;
        if (outcome.status === "mfa_required") {
          if (outcome.role && outcome.role !== "admin" && outcome.role !== "moderator") {
            onSetError(`Access denied: role "${outcome.role}" requires admin or moderator privileges.`);
            onSetAuthenticating(false);
            return;
          }
          setMfaChallenge({
            mfa_challenge_token: outcome.mfa_challenge_token,
            factors: outcome.factors,
            user_id: outcome.user_id,
            role: outcome.role,
          });
          onSetAuthenticating(false);
          return;
        }
        await onEstablishJwt(outcome.tokens.access_token);
      } catch (err) {
        if (sessionSeqRef.current !== nextSeq) return;
        reportAdminError(err, { action: "loginWithPassword" });
        onSetError(formatAdminError(err instanceof Error ? err : null, "Sign in failed."));
        onSetAuthenticating(false);
      }
    },
    [onEstablishJwt, onSetAuthenticating, onSetError, sessionSeqRef]
  );

  const handleSubmitMfaCode = useCallback(
    async (code: string) => {
      if (!mfaChallenge) return;
      const nextSeq = ++sessionSeqRef.current;
      onSetAuthenticating(true);
      onSetError(null);
      try {
        const pair = await completeAdminMfaLogin(mfaChallenge.mfa_challenge_token, code);
        if (sessionSeqRef.current !== nextSeq) return;
        setMfaChallenge(null);
        await onEstablishJwt(pair.access_token);
      } catch (err) {
        if (sessionSeqRef.current !== nextSeq) return;
        reportAdminError(err, { action: "completeAdminMfaLogin" });
        onSetError(formatAdminError(err instanceof Error ? err : null, "2FA verification failed."));
        onSetAuthenticating(false);
      }
    },
    [mfaChallenge, onEstablishJwt, onSetAuthenticating, onSetError, sessionSeqRef]
  );

  const handleCancelMfa = useCallback(() => {
    sessionSeqRef.current += 1;
    setMfaChallenge(null);
    onSetAuthenticating(false);
    onSetError(null);
  }, [onSetAuthenticating, onSetError, sessionSeqRef]);

  return {
    mfaChallenge,
    clearMfaChallenge,
    handleLoginWithPassword,
    handleSubmitMfaCode,
    handleCancelMfa,
  } as const;
}
