import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Lock, ShieldOff } from "lucide-react-native";
import { Banner } from "@/src/components/ui/Banner";
import { BottomSheet } from "@/src/components/ui/BottomSheet";
import { Chip } from "@/src/components/ui/Chip";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type CoachConsentScope,
  type ConsentGrantSummary,
  type MarketplaceEnrollment,
  vitalClient,
} from "@/src/lib/api";
import { formatConsentScope } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

const ALL_SCOPES: readonly CoachConsentScope[] = [
  "meals",
  "workouts",
  "measurements",
  "checkins",
];

const DURATION_OPTIONS = [7, 30, 90] as const;

export interface ConsentGrantSheetProps {
  readonly visible: boolean;
  readonly enrollment: MarketplaceEnrollment | null;
  readonly onClose: () => void;
  readonly onUpdated: (grant: ConsentGrantSummary) => Promise<void> | void;
}

interface ConsentGrantBodyProps {
  readonly enrollment: MarketplaceEnrollment;
  readonly onClose: () => void;
  readonly onUpdated: (grant: ConsentGrantSummary) => Promise<void> | void;
}

function ConsentGrantBody({ enrollment, onClose, onUpdated }: ConsentGrantBodyProps) {
  const { palette } = useTheme();
  const grant = enrollment.consent_grant;
  // Unticked by default per DPDP Act 2023 privacy rules unless an active grant already exists
  const [selectedScopes, setSelectedScopes] = useState<CoachConsentScope[]>(() =>
    grant?.granted ? [...grant.scopes] : []
  );
  const [includeBodyMetrics, setIncludeBodyMetrics] = useState<boolean>(() =>
    grant?.granted ? Boolean(grant.include_body_metrics) : false
  );
  const [durationDays, setDurationDays] = useState<number>(30);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasActiveGrant = Boolean(grant?.id && grant.granted);

  function toggleScope(scope: CoachConsentScope, next: boolean): void {
    setSelectedScopes((prev) => {
      if (next) return prev.includes(scope) ? prev : [...prev, scope];
      return prev.filter((item) => item !== scope);
    });
  }

  async function handleSave(): Promise<void> {
    if (busy || selectedScopes.length === 0) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const updated = await vitalClient.updateEnrollmentConsent(enrollment.id, {
        granted: true,
        scopes: selectedScopes,
        include_body_metrics: includeBodyMetrics,
        duration_days: durationDays,
      });
      await onUpdated(updated);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save Coach Pass consent.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(): Promise<void> {
    if (busy || !grant?.id) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const revoked = await vitalClient.revokeConsentGrant(grant.id);
      setSelectedScopes([]);
      setIncludeBodyMetrics(false);
      await onUpdated(revoked);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not revoke Coach Pass access.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.body} accessibilityState={{ busy }}>
      {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}
      <Banner
        tone="info"
        message="All scopes start unticked by default. Share only what helps your coach and revoke anytime in one tap."
      />

      <View style={styles.list}>
        {ALL_SCOPES.map((scope) => (
          <Toggle
            key={scope}
            testID={`consent-scope-${scope}`}
            label={formatConsentScope(scope)}
            value={selectedScopes.includes(scope)}
            onValueChange={(next) => toggleScope(scope, next)}
          />
        ))}
        <Toggle
          testID="consent-include-body-metrics"
          label="Include Body Metrics (Weight & Waist)"
          subtitle="Optional — stays hidden unless explicitly enabled"
          value={includeBodyMetrics}
          onValueChange={setIncludeBodyMetrics}
        />
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SHARING DURATION</Text>
      <View style={styles.durationRow}>
        {DURATION_OPTIONS.map((days) => (
          <Chip
            key={days}
            testID={`consent-duration-${days}`}
            label={`${formatNumber(days)} days`}
            selected={durationDays === days}
            onPress={() => setDurationDays(days)}
          />
        ))}
      </View>

      {selectedScopes.length === 0 ? (
        <View style={styles.hintRow}>
          <Lock size={14} color={palette.textMuted} />
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Select at least one scope above to grant access, or close to keep all data private.
          </Text>
        </View>
      ) : null}

      <VitalButton
        testID="consent-save-btn"
        label="Save Coach Pass Consent"
        disabled={selectedScopes.length === 0}
        loading={busy}
        onPress={() => void handleSave()}
      />

      {hasActiveGrant ? (
        <VitalButton
          testID="consent-revoke-btn"
          label="Revoke Access Immediately"
          variant="danger"
          loading={busy}
          icon={<ShieldOff size={16} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
          onPress={() => void handleRevoke()}
        />
      ) : null}
    </View>
  );
}

export function ConsentGrantSheet({
  visible,
  enrollment,
  onClose,
  onUpdated,
}: ConsentGrantSheetProps) {
  const grant = enrollment?.consent_grant;
  const bodyKey = enrollment
    ? `${enrollment.id}:${grant?.id ?? "none"}:${grant?.granted ? "1" : "0"}:${grant?.scopes.join(",") ?? ""}`
    : "empty";

  return (
    <BottomSheet
      testID="consent-grant-sheet"
      visible={visible}
      onClose={onClose}
      title="Coach Pass Data Consent"
      subtitle={enrollment?.coach_display_name ?? "Verified Coach"}
      maxHeight={640}
    >
      {visible && enrollment ? (
        <ConsentGrantBody
          key={bodyKey}
          enrollment={enrollment}
          onClose={onClose}
          onUpdated={onUpdated}
        />
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: SPACING.md },
  list: { gap: SPACING.xs },
  durationRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  hintRow: { flexDirection: "row", alignItems: "center", gap: 6 },
});
