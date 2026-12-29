import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ShieldAlert, Trash2 } from "lucide-react-native";
import { DpdpExportCard } from "@/src/components/account/DpdpExportCard";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { Chip } from "@/src/components/ui/Chip";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type {
  AccountDeletionStatusResponse,
  DeletionReasonCode,
  DpdpExportResponse,
} from "@/src/lib/api";
import { formatDeletionReasonCode, formatDeletionStatus } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { formatLocalDate, formatLocalTime } from "@/src/lib/timezone";
import { SPACING, TYPE } from "@/src/theme/tokens";

const REASON_OPTIONS: readonly DeletionReasonCode[] = [
  "no_longer_needed",
  "privacy_preference",
  "switching_app",
  "other",
] as const;

const ERASURE_SCOPE_ITEMS: readonly string[] = [
  "Account profile, measurements, goals, meals, workouts, and VITA memory",
  "Private camera evidence stored in vital-evidence-private",
  "Pulse PostMedia, video thumbnails, VTT captions, and active Stories",
  "Profile avatars, previous export files, active sessions, and passkeys",
] as const;

const DEFAULT_RETENTION_NOTICE =
  "Statutory financial, GST/TCS, TDS Sec 194-O, invoice, payout, and double-entry ledger records are retained in anonymized form ('deleted_user') as required by tax and accounting law.";

interface AccountExportDeletionCardProps {
  readonly exportJob: DpdpExportResponse | null;
  readonly exporting: boolean;
  readonly sharingExport: boolean;
  readonly onGenerateExport: () => void;
  readonly onShareExport: () => void;
  readonly deletionStatus: AccountDeletionStatusResponse | null;
  readonly reasonCode: DeletionReasonCode;
  readonly onSelectReasonCode: (code: DeletionReasonCode) => void;
  readonly stepUpPassword: string;
  readonly onChangeStepUpPassword: (val: string) => void;
  readonly stepUpCode: string;
  readonly onChangeStepUpCode: (val: string) => void;
  readonly stepUpError: string | null;
  readonly busyDeletionAction: "schedule" | "cancel" | "immediate" | null;
  readonly onScheduleDeletion: () => void;
  readonly onCancelScheduledDeletion: () => void;
  readonly onConfirmImmediateDeletion: () => void;
}

export function AccountExportDeletionCard(props: AccountExportDeletionCardProps) {
  const { palette } = useTheme();
  const [confirmImmediateOpen, setConfirmImmediateOpen] = useState(false);

  const delStatus = props.deletionStatus;
  const rawStatus = delStatus?.status ?? "none";
  const isScheduled = rawStatus === "scheduled";
  const isCompleted = rawStatus === "completed";
  const statusTone = isScheduled ? "warning" : isCompleted ? "neutral" : "info";
  const retentionNotice = delStatus?.retention_notice?.trim() || DEFAULT_RETENTION_NOTICE;

  return (
    <View style={styles.container}>
      <DpdpExportCard
        exportJob={props.exportJob}
        exporting={props.exporting}
        sharingExport={props.sharingExport}
        onGenerateExport={props.onGenerateExport}
        onShareExport={props.onShareExport}
      />

      <VitalSurface testID="dpdp-deletion-card" style={styles.card}>
        <View style={styles.headerRow}>
          <Trash2 size={18} color={palette.errorText} />
          <Text style={[TYPE.h3, { color: palette.textPrimary, flex: 1 }]}>
            {i18n.t("privacyLedger.deletionTitle")}
          </Text>
          <Badge
            testID="deletion-status-badge"
            tone={statusTone}
            label={formatDeletionStatus(rawStatus)}
          />
        </View>
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          {i18n.t("privacyLedger.deletionSubtitle")}
        </Text>

        {isScheduled && delStatus?.scheduled_purge_at ? (
          <Banner
            testID="deletion-scheduled-banner"
            tone="warning"
            title="Cooling-Off Window Active"
            message={`Your account is scheduled for erasure on ${formatLocalDate(delStatus.scheduled_purge_at)} at ${formatLocalTime(delStatus.scheduled_purge_at)}. You can cancel anytime before then with zero impact on your data.`}
          />
        ) : null}

        <VitalSurface elevated testID="deletion-erasure-scope" style={styles.scopeBox}>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>What will be erased</Text>
          {ERASURE_SCOPE_ITEMS.map((item) => (
            <Text key={item} style={[TYPE.caption, { color: palette.textSecondary }]}>
              • {item}
            </Text>
          ))}
        </VitalSurface>

        <Banner
          testID="deletion-retention-notice"
          tone="info"
          title="Statutory Financial Retention Disclosure"
          message={retentionNotice}
        />

        <View style={styles.fieldBlock}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Optional reason (no feedback required)
          </Text>
          <View style={styles.chipRow}>
            {REASON_OPTIONS.map((code) => (
              <Chip
                key={code}
                testID={`deletion-reason-${code}`}
                label={formatDeletionReasonCode(code)}
                selected={props.reasonCode === code}
                onPress={() => props.onSelectReasonCode(code)}
              />
            ))}
          </View>
        </View>

        <VitalSurface elevated style={styles.stepUpBox}>
          <View style={styles.headerRow}>
            <ShieldAlert size={16} color={palette.accentAI} />
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Step-Up Verification</Text>
          </View>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {i18n.t("privacyLedger.stepUpHint")}
          </Text>
          {props.stepUpError ? <ErrorBanner message={props.stepUpError} /> : null}
          <VitalInput
            testID="deletion-stepup-password-input"
            label="Account Password"
            placeholder="Enter password"
            secureTextEntry
            value={props.stepUpPassword}
            onChangeText={props.onChangeStepUpPassword}
          />
          <VitalInput
            testID="deletion-stepup-code-input"
            label="2FA or Backup Code (if 2FA enabled)"
            placeholder="6-digit code or backup code"
            autoCapitalize="none"
            value={props.stepUpCode}
            onChangeText={props.onChangeStepUpCode}
          />
        </VitalSurface>

        <View style={styles.btnStack}>
          {isScheduled ? (
            <VitalButton
              testID="deletion-cancel-schedule-btn"
              label={i18n.t("privacyLedger.cancelScheduleBtn")}
              variant="secondary"
              loading={props.busyDeletionAction === "cancel"}
              disabled={props.busyDeletionAction !== null}
              onPress={props.onCancelScheduledDeletion}
            />
          ) : (
            <VitalButton
              testID="deletion-schedule-btn"
              label={i18n.t("privacyLedger.scheduleBtn")}
              variant="secondary"
              loading={props.busyDeletionAction === "schedule"}
              disabled={props.busyDeletionAction !== null}
              onPress={props.onScheduleDeletion}
            />
          )}

          {!confirmImmediateOpen ? (
            <VitalButton
              testID="deletion-immediate-btn"
              label={i18n.t("privacyLedger.deleteNowBtn")}
              variant="danger"
              disabled={props.busyDeletionAction !== null}
              onPress={() => setConfirmImmediateOpen(true)}
            />
          ) : (
            <VitalSurface elevated testID="deletion-immediate-confirm-box" style={styles.confirmBox}>
              <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
                Immediate erasure permanently removes your account, media, and sessions right away.
                If you prefer time to decide, you can schedule a cooling-off window instead.
              </Text>
              <VitalButton
                testID="deletion-confirm-immediate-btn"
                label={i18n.t("privacyLedger.confirmDeleteNowBtn")}
                variant="danger"
                loading={props.busyDeletionAction === "immediate"}
                onPress={props.onConfirmImmediateDeletion}
              />
              <VitalButton
                testID="deletion-dismiss-immediate-btn"
                label={i18n.t("common.cancel")}
                variant="secondary"
                disabled={props.busyDeletionAction === "immediate"}
                onPress={() => setConfirmImmediateOpen(false)}
              />
            </VitalSurface>
          )}
        </View>
      </VitalSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.lg },
  card: { gap: SPACING.md },
  headerRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  scopeBox: { gap: 4 },
  stepUpBox: { gap: SPACING.sm },
  confirmBox: { gap: SPACING.sm },
  fieldBlock: { gap: SPACING.xs },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  btnStack: { gap: SPACING.sm },
});
