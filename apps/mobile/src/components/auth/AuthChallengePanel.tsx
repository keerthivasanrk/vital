import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { KeyRound, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { GhostButton } from "@/src/components/ui/Button";
import { Chip } from "@/src/components/ui/Chip";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface MfaChallengeState {
  readonly kind: "mfa";
  readonly mfaChallengeToken: string;
  readonly factors: readonly string[];
}

export interface OtpChallengeState {
  readonly kind: "otp";
  readonly channel: "email" | "phone";
  readonly identifier: string;
  readonly challengeId: string | null;
  readonly maskedTarget: string | null;
  readonly previewCode: string | null;
}

export type AuthChallengeState = MfaChallengeState | OtpChallengeState;

interface AuthChallengePanelProps {
  readonly challenge: AuthChallengeState;
  readonly code: string;
  readonly onChangeCode: (val: string) => void;
  readonly onSelectOtpChannel: (channel: "email" | "phone") => void;
  readonly onChangeOtpIdentifier: (val: string) => void;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onSubmitMfa: () => void;
  readonly onRequestOtp: () => void;
  readonly onSubmitOtp: () => void;
  readonly onCancel: () => void;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled auth challenge state: ${String(value)}`);
}

function formatFactorLabel(factor: string): string {
  const normalized = factor.trim().toLowerCase();
  if (normalized === "totp") return "Authenticator App";
  if (normalized === "backup_code") return "Backup Code";
  return "Verified Factor";
}

export function AuthChallengePanel(props: AuthChallengePanelProps) {
  const { palette } = useTheme();
  const { challenge, code, loading, error } = props;

  switch (challenge.kind) {
    case "mfa":
      return (
        <VitalSurface testID="auth-mfa-challenge-panel" style={styles.card}>
          <View style={styles.headerRow}>
            <ShieldCheck size={20} color={palette.accentLimeText} />
            <Text style={[TYPE.h2, { color: palette.textPrimary, flex: 1 }]}>
              {i18n.t("auth.mfaTitle")}
            </Text>
          </View>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            {i18n.t("auth.mfaSubtitle")}
          </Text>
          {challenge.factors.length > 0 ? (
            <View testID="auth-mfa-factors" style={styles.badgeRow}>
              {challenge.factors.map((f) => (
                <Badge key={f} tone="info" label={formatFactorLabel(f)} />
              ))}
            </View>
          ) : null}
          <VitalInput
            testID="auth-mfa-code-input"
            label={i18n.t("auth.mfaCodeLabel")}
            placeholder="123456 or ABCD-1111"
            autoCapitalize="none"
            value={code}
            onChangeText={props.onChangeCode}
          />
          {error ? <ErrorBanner message={error} /> : null}
          <VitalButton testID="auth-mfa-submit-btn" label={i18n.t("auth.mfaSubmit")} loading={loading} onPress={props.onSubmitMfa} />
          <VitalButton testID="auth-mfa-cancel-btn" label={i18n.t("common.cancel")} variant="secondary" disabled={loading} onPress={props.onCancel} />
        </VitalSurface>
      );

    case "otp":
      return (
        <VitalSurface testID="auth-otp-challenge-panel" style={styles.card}>
          <View style={styles.headerRow}>
            <KeyRound size={20} color={palette.accentCyan} />
            <Text style={[TYPE.h2, { color: palette.textPrimary, flex: 1 }]}>
              {i18n.t("auth.otpTitle")}
            </Text>
          </View>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            {i18n.t("auth.otpSubtitle")}
          </Text>
          <View style={styles.chipRow}>
            <Chip testID="otp-channel-email" label="Email" selected={challenge.channel === "email"} onPress={() => props.onSelectOtpChannel("email")} />
            <Chip testID="otp-channel-phone" label="Phone" selected={challenge.channel === "phone"} onPress={() => props.onSelectOtpChannel("phone")} />
          </View>
          <VitalInput
            testID="otp-identifier-input"
            label={challenge.channel === "email" ? "Email Address" : "Phone Number"}
            placeholder={challenge.channel === "email" ? "you@example.com" : "+919876543210"}
            keyboardType={challenge.channel === "email" ? "email-address" : "phone-pad"}
            autoCapitalize="none"
            value={challenge.identifier}
            onChangeText={props.onChangeOtpIdentifier}
          />
          {!challenge.challengeId ? (
            <>
              {error ? <ErrorBanner message={error} /> : null}
              <VitalButton testID="otp-request-btn" label={i18n.t("auth.otpSendBtn")} loading={loading} onPress={props.onRequestOtp} />
            </>
          ) : (
            <>
              <Text testID="otp-sent-target" style={[TYPE.caption, { color: palette.textSecondary }]}>
                One-time code sent to {challenge.maskedTarget ?? challenge.identifier}
              </Text>
              {challenge.previewCode ? (
                <Banner
                  testID="otp-sandbox-preview-badge"
                  tone="info"
                  title="Sandbox Preview Code"
                  message={`Use code ${challenge.previewCode} (dev/sandbox only)`}
                />
              ) : null}
              <VitalInput
                testID="otp-code-input"
                label="One-Time Code"
                placeholder="123456"
                keyboardType="number-pad"
                maxLength={10}
                value={code}
                onChangeText={props.onChangeCode}
              />
              {error ? <ErrorBanner message={error} /> : null}
              <VitalButton testID="otp-verify-submit-btn" label={i18n.t("auth.otpVerifyBtn")} loading={loading} onPress={props.onSubmitOtp} />
              <VitalButton testID="otp-resend-btn" label="Resend Code" variant="secondary" disabled={loading} onPress={props.onRequestOtp} />
            </>
          )}
          <GhostButton testID="otp-back-btn" compact label={i18n.t("auth.otpBackBtn")} disabled={loading} onPress={props.onCancel} />
        </VitalSurface>
      );

    default:
      return assertNever(challenge);
  }
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
});
