import { useEffect, useRef, useState } from "react";
import type { AuthChallengeState } from "@/src/components/auth/AuthChallengePanel";
import { calculateExactAge, MINIMUM_ADULT_AGE } from "@/src/components/auth/ageGate";
import { useAuth } from "@/src/context/AuthContext";
import { vitalClient } from "@/src/lib/api";
import { detectDefaultApiBase } from "@/src/lib/api/baseUrlResolver";

export function useAuthScreenState() {
  const {
    token, needsSetup, apiBaseUrl, signIn, completeMfaSignIn,
    signInWithOtp, register, completeSetup, setApiBaseUrl,
  } = useAuth();

  const [mode, setMode] = useState<"register" | "login">("register");
  const [showDevServer, setShowDevServer] = useState(false);
  const [serverUrl, setServerUrlState] = useState(apiBaseUrl);
  const hasEditedServerUrlRef = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [dob, setDob] = useState("1998-05-15");
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [ageBlocked, setAgeBlocked] = useState(false);
  const [challengeState, setChallengeState] = useState<AuthChallengeState | null>(null);
  const [challengeCode, setChallengeCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasEditedServerUrlRef.current) setServerUrlState(apiBaseUrl);
  }, [apiBaseUrl]);

  function setServerUrl(val: string): void {
    hasEditedServerUrlRef.current = true;
    setServerUrlState(val);
  }

  async function resetServerUrl(): Promise<void> {
    const detected = detectDefaultApiBase();
    hasEditedServerUrlRef.current = false;
    setServerUrlState(detected);
    await setApiBaseUrl(detected);
  }

  function changeMode(next: "register" | "login"): void {
    setError(null);
    setChallengeState(null);
    setChallengeCode("");
    setMode(next);
  }

  function startOtpMode(): void {
    setError(null);
    setChallengeCode("");
    setChallengeState({
      kind: "otp",
      channel: "email",
      identifier: email.trim(),
      challengeId: null,
      maskedTarget: null,
      previewCode: null,
    });
  }

  function cancelChallenge(): void {
    setError(null);
    setChallengeState(null);
    setChallengeCode("");
  }

  function selectOtpChannel(channel: "email" | "phone"): void {
    setError(null);
    setChallengeCode("");
    setChallengeState((prev) =>
      prev?.kind === "otp"
        ? {
            kind: "otp",
            channel,
            identifier: channel === "email" && !prev.identifier ? email.trim() : prev.identifier,
            challengeId: null,
            maskedTarget: null,
            previewCode: null,
          }
        : prev
    );
  }

  function updateOtpIdentifier(val: string): void {
    setChallengeState((prev) => (prev?.kind === "otp" ? { ...prev, identifier: val } : prev));
  }

  async function handleAuth(): Promise<void> {
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError("Please enter your email and password.");
      return;
    }
    if (mode === "register") {
      if (!displayName.trim()) {
        setError("Please enter your display name.");
        return;
      }
      const age = calculateExactAge(dob);
      if (age === null) {
        setError("Please enter a valid Date of Birth in YYYY-MM-DD format.");
        return;
      }
      if (age < MINIMUM_ADULT_AGE) {
        setAgeBlocked(true);
        return;
      }
      if (!dpdpConsent) {
        setError("Please review and opt into DPDP health-data processing consent to register.");
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === "register") {
        await register({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          dob: dob.trim(),
          dpdpHealthConsent: dpdpConsent,
          baseUrl: serverUrl,
        });
      } else {
        const res = await signIn(email.trim(), password, serverUrl);
        if (res.mfaRequired) {
          setChallengeCode("");
          setChallengeState({ kind: "mfa", mfaChallengeToken: res.mfaChallengeToken, factors: res.factors });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      if (msg.toLowerCase().includes("already registered") && mode === "register") {
        setMode("login");
        setError("Account already exists — switched to Sign In.");
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaSubmit(): Promise<void> {
    if (challengeState?.kind !== "mfa") return;
    const cleaned = challengeCode.trim();
    if (!cleaned) {
      setError("Enter your 6-digit authenticator code or backup code.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await completeMfaSignIn(challengeState.mfaChallengeToken, cleaned);
      setChallengeState(null);
      setChallengeCode("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Two-factor verification failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleOtpRequest(): Promise<void> {
    if (challengeState?.kind !== "otp") return;
    const identifier = challengeState.identifier.trim();
    if (!identifier) {
      setError(
        challengeState.channel === "email"
          ? "Enter your email address to receive a one-time code."
          : "Enter your phone number to receive a one-time code."
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      if (serverUrl.trim()) await setApiBaseUrl(serverUrl, false);
      const res = await vitalClient.requestOtpChallenge({
        channel: challengeState.channel,
        identifier,
        purpose: "login",
      });
      const preview = (res.sandbox_code_preview ?? res.dev_code ?? "").trim() || null;
      setChallengeCode("");
      setChallengeState({
        kind: "otp",
        channel: challengeState.channel,
        identifier,
        challengeId: res.challenge_id,
        maskedTarget: res.masked_target,
        previewCode: preview,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send one-time code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleOtpVerify(): Promise<void> {
    if (challengeState?.kind !== "otp" || !challengeState.challengeId) return;
    const cleaned = challengeCode.trim();
    if (!cleaned) {
      setError("Enter the 6-digit one-time code.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signInWithOtp(challengeState.challengeId, cleaned, serverUrl);
      setChallengeState(null);
      setChallengeCode("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired one-time code.");
    } finally {
      setLoading(false);
    }
  }

  return {
    token, needsSetup, completeSetup, mode, changeMode, showDevServer, setShowDevServer,
    serverUrl, setServerUrl, resetServerUrl, email, setEmail, password, setPassword, displayName,
    setDisplayName, dob, setDob, dpdpConsent, setDpdpConsent, ageBlocked, setAgeBlocked,
    challengeState, challengeCode, setChallengeCode, loading, error, startOtpMode,
    cancelChallenge, selectOtpChannel, updateOtpIdentifier, handleAuth, handleMfaSubmit,
    handleOtpRequest, handleOtpVerify,
  };
}
