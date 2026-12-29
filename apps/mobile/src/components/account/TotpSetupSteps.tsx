import React, { useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";
import { Copy, KeyRound, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { TotpSetupResponse } from "@/src/lib/api";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export function TotpSetupKeyStep({
  setupData,
  busy,
  onContinue,
}: {
  readonly setupData: TotpSetupResponse | null;
  readonly busy: boolean;
  readonly onContinue: () => void;
}) {
  const { palette } = useTheme();
  const [secretCopied, setSecretCopied] = useState(false);

  return (
    <>
      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
        Step 1 of 3: Add this setup key to Google Authenticator, 1Password, or Apple Passwords.
      </Text>
      {setupData ? (
        <VitalSurface elevated style={styles.secretBox}>
          <Text style={[TYPE.caption, { color: palette.accentCyan }]}>MANUAL SETUP SECRET</Text>
          <Text
            selectable
            testID="totp-secret-value"
            style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}
          >
            {setupData.secret}
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>PROVISIONING URI</Text>
          <Text selectable testID="totp-otpauth-uri" style={[TYPE.caption, { color: palette.textMuted }]}>
            {setupData.otpauth_uri}
          </Text>
        </VitalSurface>
      ) : null}
      {secretCopied ? <Badge tone="success" label="Setup key shared / copied" /> : null}
      {setupData ? (
        <VitalButton
          testID="totp-copy-secret-btn"
          label="Copy / Share Setup Key"
          variant="secondary"
          icon={<KeyRound size={15} color={palette.textPrimary} />}
          onPress={() => {
            void Share.share({ message: setupData.secret }).catch(() => {});
            setSecretCopied(true);
          }}
        />
      ) : null}
      <VitalButton
        testID="totp-next-verify-btn"
        label="Continue to 6-Digit Verification"
        disabled={!setupData || busy}
        onPress={onContinue}
      />
    </>
  );
}

export function TotpVerifyCodeStep({
  code,
  onChangeCode,
  busy,
  onSubmit,
  onBack,
}: {
  readonly code: string;
  readonly onChangeCode: (val: string) => void;
  readonly busy: boolean;
  readonly onSubmit: () => void;
  readonly onBack: () => void;
}) {
  const { palette } = useTheme();
  return (
    <>
      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
        Step 2 of 3: Enter the 6-digit code from your authenticator app to confirm.
      </Text>
      <VitalInput
        testID="totp-confirm-code-input"
        label="6-Digit Authenticator Code"
        placeholder="123456"
        keyboardType="number-pad"
        maxLength={16}
        value={code}
        onChangeText={onChangeCode}
      />
      <VitalButton
        testID="totp-confirm-submit-btn"
        label="Verify & Enable 2FA"
        loading={busy}
        icon={<ShieldCheck size={15} color={palette.accentLimeInk} />}
        onPress={onSubmit}
      />
      <VitalButton
        testID="totp-back-setup-btn"
        label="Back to Setup Key"
        variant="secondary"
        disabled={busy}
        onPress={onBack}
      />
    </>
  );
}

export function TotpBackupCodesStep({
  codes,
  onDone,
}: {
  readonly codes: readonly string[];
  readonly onDone: () => void;
}) {
  const { palette } = useTheme();
  const [savedNotice, setSavedNotice] = useState(false);

  async function handleCopyShare(): Promise<void> {
    try {
      await Share.share({ title: "VITAL 2FA Backup Codes", message: codes.join("\n") });
    } catch {
      // User dismissed share sheet; still acknowledge local copy/review
    }
    setSavedNotice(true);
  }

  return (
    <View style={styles.body} testID="totp-backup-codes-step">
      <Banner
        tone="warning"
        title="Save Your 8 Backup Codes Now"
        message="Each code works once if you lose access to your authenticator. They are shown only once."
      />
      <VitalSurface elevated style={styles.codesGrid}>
        {codes.map((c, idx) => (
          <View key={c} style={styles.codePill}>
            <Text
              selectable
              testID={`totp-backup-code-${idx}`}
              style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.textPrimary }]}
            >
              {c}
            </Text>
          </View>
        ))}
      </VitalSurface>
      {savedNotice ? (
        <Badge testID="totp-codes-saved-badge" tone="success" label="Backup codes ready / saved" />
      ) : null}
      <VitalButton
        testID="totp-copy-backup-btn"
        label="Copy / Save Backup Codes"
        variant="secondary"
        icon={<Copy size={15} color={palette.textPrimary} />}
        onPress={() => void handleCopyShare()}
      />
      <VitalButton
        testID="totp-backup-done-btn"
        label="I Have Saved My Backup Codes"
        onPress={onDone}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: SPACING.md },
  secretBox: { gap: 4 },
  codesGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  codePill: { width: "47%" },
});
