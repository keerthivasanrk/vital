import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  TotpBackupCodesStep,
  TotpSetupKeyStep,
  TotpVerifyCodeStep,
} from "@/src/components/account/TotpSetupSteps";
import { Banner } from "@/src/components/ui/Banner";
import { VitalModal } from "@/src/components/ui/Modal";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import { type TotpSetupResponse, vitalClient } from "@/src/lib/api";
import { SPACING, TYPE } from "@/src/theme/tokens";

export type TotpModalMode = "setup" | "regenerate" | "disable";

interface TotpSetupModalProps {
  readonly visible: boolean;
  readonly mode: TotpModalMode;
  readonly onClose: () => void;
  readonly onTotpChanged: (enabled: boolean) => Promise<void> | void;
}

function TotpModalBody({
  mode,
  onClose,
  onTotpChanged,
}: {
  readonly mode: TotpModalMode;
  readonly onClose: () => void;
  readonly onTotpChanged: (enabled: boolean) => Promise<void> | void;
}) {
  const { palette } = useTheme();
  const [step, setStep] = useState<"setup" | "verify" | "backup">(
    mode === "setup" ? "setup" : "verify"
  );
  const [setupData, setSetupData] = useState<TotpSetupResponse | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [backupCodes, setBackupCodes] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(mode === "setup");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "setup") return;
    let active = true;
    (async () => {
      setBusy(true);
      setErrorMsg(null);
      try {
        const res = await vitalClient.setupTotp();
        if (active) setSetupData(res);
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : "Could not initialize 2FA setup.");
        }
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [mode]);

  async function handleConfirmSetup(): Promise<void> {
    if (busy) return;
    const cleaned = code.trim();
    if (cleaned.length < 6) {
      setErrorMsg("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.confirmTotp(cleaned);
      setBackupCodes(res.backup_codes);
      setStep("backup");
      await onTotpChanged(Boolean(res.enabled));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Invalid authenticator code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerate(): Promise<void> {
    if (busy) return;
    const cleaned = code.trim();
    if (cleaned.length < 6) {
      setErrorMsg("Enter your current 6-digit authenticator code.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.regenerateBackupCodes(cleaned);
      setBackupCodes(res.backup_codes);
      setStep("backup");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not regenerate backup codes.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable(): Promise<void> {
    if (busy) return;
    const pwd = password.trim();
    const cleanedCode = code.trim();
    if (!pwd && !cleanedCode) {
      setErrorMsg("Enter your password or a 2FA/backup code to disable 2FA.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.disableTotp({
        ...(pwd ? { password: pwd } : {}),
        ...(cleanedCode ? { code: cleanedCode } : {}),
      });
      await onTotpChanged(false);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  }

  if (step === "backup" && backupCodes.length > 0) {
    return <TotpBackupCodesStep codes={backupCodes} onDone={onClose} />;
  }

  return (
    <View style={styles.body}>
      {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}

      {mode === "setup" && step === "setup" ? (
        <TotpSetupKeyStep setupData={setupData} busy={busy} onContinue={() => setStep("verify")} />
      ) : null}

      {mode === "setup" && step === "verify" ? (
        <TotpVerifyCodeStep
          code={code}
          onChangeCode={setCode}
          busy={busy}
          onSubmit={() => void handleConfirmSetup()}
          onBack={() => setStep("setup")}
        />
      ) : null}

      {mode === "regenerate" ? (
        <>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Enter your current 6-digit TOTP code to mint 8 fresh single-use backup codes.
          </Text>
          <VitalInput
            testID="totp-regen-code-input"
            label="Current 6-Digit Code"
            placeholder="123456"
            keyboardType="number-pad"
            maxLength={16}
            value={code}
            onChangeText={setCode}
          />
          <VitalButton
            testID="totp-regen-submit-btn"
            label="Generate 8 New Backup Codes"
            loading={busy}
            onPress={() => void handleRegenerate()}
          />
        </>
      ) : null}

      {mode === "disable" ? (
        <>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Confirm your password or a 2FA/backup code to turn off two-factor authentication.
          </Text>
          <VitalInput
            testID="totp-disable-password-input"
            label="Account Password"
            placeholder="Enter password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <VitalInput
            testID="totp-disable-code-input"
            label="Or Current 2FA / Backup Code"
            placeholder="6-digit code or backup code"
            autoCapitalize="none"
            value={code}
            onChangeText={setCode}
          />
          <VitalButton
            testID="totp-disable-submit-btn"
            label="Verify & Disable 2FA"
            variant="danger"
            loading={busy}
            onPress={() => void handleDisable()}
          />
        </>
      ) : null}
    </View>
  );
}

export function TotpSetupModal({ visible, mode, onClose, onTotpChanged }: TotpSetupModalProps) {
  const titleMap: Readonly<Record<TotpModalMode, string>> = {
    setup: "Set Up Authenticator (2FA)",
    regenerate: "Regenerate Backup Codes",
    disable: "Disable Two-Factor Auth",
  };
  return (
    <VitalModal
      testID="totp-setup-modal"
      visible={visible}
      onClose={onClose}
      title={titleMap[mode]}
      subtitle="Step-up protected authenticator controls"
    >
      {visible ? (
        <TotpModalBody key={mode} mode={mode} onClose={onClose} onTotpChanged={onTotpChanged} />
      ) : null}
    </VitalModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: SPACING.md },
});
