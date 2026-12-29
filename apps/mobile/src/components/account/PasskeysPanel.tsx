import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Fingerprint, Key, Shield } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { PasskeyItem } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import type {
  BiometricHardwareStatus,
  PasskeyCapabilityStatus,
} from "@/src/lib/sensors/biometricBridge";
import { formatLocalDate, formatLocalTime } from "@/src/lib/timezone";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface PasskeysPanelProps {
  readonly passkeys: readonly PasskeyItem[];
  readonly revokingPasskeyId: string | null;
  readonly onRevokePasskey: (passkeyId: string) => void;
  readonly onAttemptPasskeyRegister: () => void;
  readonly passkeyCapability: PasskeyCapabilityStatus;
  readonly biometricStatus: BiometricHardwareStatus | null;
  readonly biometricEnabled: boolean;
  readonly biometricBusy: boolean;
  readonly biometricError: string | null;
  readonly onToggleBiometric: (next: boolean) => void;
}

function formatTransports(transports: readonly string[]): string {
  if (!transports || transports.length === 0) return "Device passkey";
  return transports
    .map((t) =>
      t === "internal"
        ? "Built-in"
        : t === "hybrid"
          ? "Cross-device"
          : t.toUpperCase()
    )
    .join(" · ");
}

export function PasskeysPanel({
  passkeys,
  revokingPasskeyId,
  onRevokePasskey,
  onAttemptPasskeyRegister,
  passkeyCapability,
  biometricStatus,
  biometricEnabled,
  biometricBusy,
  biometricError,
  onToggleBiometric,
}: PasskeysPanelProps) {
  const { palette } = useTheme();
  const hardwareSummary = biometricStatus
    ? biometricStatus.canAuthenticate
      ? "Device biometrics enrolled & ready"
      : biometricStatus.hasHardware
        ? "Biometric hardware present — no enrollment detected"
        : "Biometric hardware unavailable in this runtime"
    : "Checking device biometric capabilities...";

  return (
    <VitalSurface testID="passkeys-biometric-panel" style={styles.card}>
      <View style={styles.headerBlock}>
        <View style={styles.titleRow}>
          <Fingerprint size={18} color={palette.accentLimeText} />
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
            {i18n.t("securityCentre.passkeysTitle")}
          </Text>
        </View>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          {i18n.t("securityCentre.passkeysSubtitle")}
        </Text>
      </View>

      <Toggle
        testID="biometric-lock-toggle"
        label={i18n.t("securityCentre.biometricToggleLabel")}
        subtitle={`${i18n.t("securityCentre.biometricToggleSubtitle")} (${hardwareSummary})`}
        value={biometricEnabled}
        loading={biometricBusy}
        error={biometricError ?? false}
        onValueChange={onToggleBiometric}
      />

      <Banner
        testID="biometric-masvs-disclosure"
        tone="info"
        title="MASVS v2 Hardware & Expo Go Disclosure"
        message={
          biometricStatus?.masvsDisclosure ??
          "Hardware-bound biometric key invalidation and native FIDO2 react-native-passkeys require an EAS Development Build."
        }
      />

      <View style={styles.dividerBlock}>
        <View style={styles.titleRow}>
          <Key size={16} color={palette.accentAI} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
            Registered Passkeys
          </Text>
          <Badge tone="neutral" label={`${passkeys.length}`} />
        </View>

        <Banner
          testID="passkey-runtime-disclosure"
          tone="info"
          message={passkeyCapability.disclosure}
        />

        {passkeys.length === 0 ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            No FIDO2 passkeys registered on this account yet.
          </Text>
        ) : (
          passkeys.map((pk) => {
            const stamp = pk.last_used_at ?? pk.created_at;
            return (
              <VitalSurface
                key={pk.id}
                elevated
                testID={`passkey-row-${pk.id}`}
                style={styles.passkeyRow}
              >
                <View style={styles.rowCopy}>
                  <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                    {pk.device_label}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                    {formatTransports(pk.transports)} ·{" "}
                    {pk.last_used_at
                      ? `Last used ${formatLocalDate(stamp)} · ${formatLocalTime(stamp)}`
                      : `Added ${formatLocalDate(stamp)}`}
                  </Text>
                </View>
                <VitalButton
                  testID={`revoke-passkey-btn-${pk.id}`}
                  label="Revoke"
                  variant="secondary"
                  compact
                  loading={revokingPasskeyId === pk.id}
                  disabled={revokingPasskeyId !== null}
                  onPress={() => onRevokePasskey(pk.id)}
                />
              </VitalSurface>
            );
          })
        )}

        <VitalButton
          testID="passkey-register-btn"
          label={
            passkeyCapability.canRegisterNativePasskey
              ? "Register Passkey on This Device"
              : "Register Passkey (Requires EAS Dev Build)"
          }
          variant="secondary"
          icon={<Shield size={15} color={palette.accentAI} />}
          onPress={onAttemptPasskeyRegister}
        />
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerBlock: { gap: 4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  dividerBlock: { gap: SPACING.sm, marginTop: SPACING.xs },
  passkeyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    flexWrap: "wrap",
  },
  rowCopy: { flex: 1, minWidth: 180, gap: 2 },
});
