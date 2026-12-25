import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ShieldCheck, Watch } from "lucide-react-native";
import { FormLensSandboxCard } from "@/src/components/train/FormLensSandboxCard";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient, type FeatureFlagsResponse, type WearableSyncStatusResponse } from "@/src/lib/api";
import { i18n } from "@/src/lib/i18n";
import {
  getHealthSyncAvailability,
  syncWearableFromBridge,
} from "@/src/lib/sensors/healthSyncBridge";
import { SPACING, TYPE } from "@/src/theme/tokens";

export function TrainSensorsSheet({
  visible,
  wearableStatus,
  featureFlags,
  onClose,
  onSynced,
}: {
  readonly visible: boolean;
  readonly wearableStatus: WearableSyncStatusResponse | null;
  readonly featureFlags: FeatureFlagsResponse | null;
  readonly onClose: () => void;
  readonly onSynced: (msg: string) => void;
}) {
  const { palette } = useTheme();
  const availability = useMemo(() => getHealthSyncAvailability(), []);
  const formLensEnabled = Boolean(featureFlags?.flags?.form_lens_spike);

  const [stepsText, setStepsText] = useState("6500");
  const [minutesText, setMinutesText] = useState("35");
  const [consentLocal, setConsentLocal] = useState(Boolean(wearableStatus?.consent_granted));
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const isConsented = consentLocal || Boolean(wearableStatus?.consent_granted);

  async function handleGrantConsent(): Promise<void> {
    setBusy(true);
    setErrorMsg(null);
    try {
      await vitalClient.updateConsent("sensor_health_sync", true);
      setConsentLocal(true);
      setSyncNotice("DPDP sensor sync consent granted.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update sensor sync consent.");
    } finally {
      setBusy(false);
    }
  }

  async function handleBridgeSync(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await syncWearableFromBridge("manual_bridge", [
        {
          externalId: `bridge-walk-${Date.now()}`,
          dataKind: "walking",
          durationMinutes: parseInt(minutesText, 10) || 30,
          steps: parseInt(stepsText, 10) || 5000,
        },
      ]);
      const msg = `Synced ${res.synced_count} item(s) as ${res.verification_tier} (+${res.xp_awarded_total} XP).`;
      setSyncNotice(msg);
      onSynced(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Wearable bridge sync failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={i18n.t("train.wearableFormLens")}
      subtitle="Honest Expo Go runtime status & DPDP sensor bridge"
    >
      {errorMsg ? <ErrorBanner message={errorMsg} /> : null}
      {syncNotice ? <Banner tone="info" message={syncNotice} /> : null}

      <VitalSurface elevated style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            <Watch size={18} color={palette.accentCyan} />
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {i18n.t("train.wearableSync")}
            </Text>
          </View>
          <Badge
            testID="wearable-status-badge"
            tone={availability.expoGo ? "warning" : "success"}
            label={availability.expoGo ? "Expo Go Runtime" : "Dev Build Ready"}
          />
        </View>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          {availability.statusLabel}
        </Text>
        <View style={styles.rowWrap}>
          <View style={styles.inputCol}>
            <VitalInput
              label="Steps"
              value={stepsText}
              onChangeText={setStepsText}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.inputCol}>
            <VitalInput
              label="Minutes"
              value={minutesText}
              onChangeText={setMinutesText}
              keyboardType="numeric"
            />
          </View>
        </View>
        {!isConsented ? (
          <VitalButton
            testID="grant-sensor-consent-btn"
            label="Grant DPDP Sensor Sync Consent"
            variant="secondary"
            loading={busy}
            icon={<ShieldCheck size={16} color={palette.accentLimeText} />}
            onPress={() => void handleGrantConsent()}
          />
        ) : (
          <VitalButton
            testID="sync-wearable-bridge-btn"
            label="Sync Activity as T1 Sensor"
            loading={busy}
            onPress={() => void handleBridgeSync()}
          />
        )}
      </VitalSurface>

      <FormLensSandboxCard formLensEnabled={formLensEnabled} />
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  inputCol: { flex: 1, minWidth: 130 },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
});
