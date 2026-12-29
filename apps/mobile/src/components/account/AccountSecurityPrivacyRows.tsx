import React from "react";
import { Text } from "react-native";
import {
  Download,
  FileCheck2,
  LogOut,
  Shield,
  ShieldCheck,
  Trash2,
} from "lucide-react-native";
import { SettingsRow } from "@/src/components/ui/SettingsRow";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { TYPE } from "@/src/theme/tokens";

export interface AccountSecurityPrivacyRowsProps {
  readonly twoFA: boolean;
  readonly activeSessions: number;
  readonly healthConsent: boolean;
  readonly onOpenSecurityCentre: () => void;
  readonly onOpenPrivacyLedger: () => void;
  readonly onToggleHealthConsent: (val: boolean) => void;
  readonly onOpenPassword: () => void;
  readonly onLogoutAllSessions: () => void;
  readonly onExportData: () => void;
  readonly onSignOut: () => void;
  readonly onOpenDeleteConfirm: () => void;
}

export function AccountSecurityPrivacyRows(props: AccountSecurityPrivacyRowsProps) {
  const { palette } = useTheme();
  const twoFaLabel = props.twoFA ? "2FA Enabled" : "2FA Not Enabled";
  const sessionsValue = `${twoFaLabel} · ${formatNumber(props.activeSessions)} active`;

  return (
    <>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SECURITY</Text>
      <VitalSurface>
        <SettingsRow
          testID="account-security-centre-row"
          title={i18n.t("accountCentre.securityCentreTitle")}
          subtitle={i18n.t("accountCentre.securityCentreSubtitle")}
          icon={
            <ShieldCheck
              size={18}
              color={props.twoFA ? palette.accentLimeText : palette.accentCyan}
            />
          }
          valueText={sessionsValue}
          onPress={props.onOpenSecurityCentre}
        />
        <SettingsRow
          testID="account-change-password-row"
          title="Change Password"
          onPress={props.onOpenPassword}
        />
        <SettingsRow
          testID="account-logout-all-row"
          title="Logout All Other Devices"
          valueText={`${formatNumber(props.activeSessions)} active`}
          onPress={props.onLogoutAllSessions}
        />
      </VitalSurface>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        DATA &amp; PRIVACY (DPDP)
      </Text>
      <VitalSurface>
        <SettingsRow
          testID="account-privacy-ledger-row"
          title={i18n.t("accountCentre.privacyLedgerTitle")}
          subtitle={i18n.t("accountCentre.privacyLedgerSubtitle")}
          icon={<FileCheck2 size={18} color={palette.accentAI} />}
          valueText="Manage"
          onPress={props.onOpenPrivacyLedger}
        />
        <SettingsRow
          testID="account-health-consent-row"
          title="Health Data Processing (DPDP)"
          subtitle="Consent for measurements, meals, workouts & private verification"
          icon={<Shield size={18} color={palette.accentLimeText} />}
          switchValue={props.healthConsent}
          onSwitchChange={props.onToggleHealthConsent}
        />
        <SettingsRow
          testID="account-export-data-row"
          title="Export My Data"
          subtitle="Portable JSON export of profile, meals, workouts, XP"
          icon={<Download size={18} color={palette.accentCyan} />}
          onPress={props.onExportData}
        />
        <SettingsRow
          testID="account-sign-out-row"
          title="Sign Out"
          icon={<LogOut size={18} color={palette.textPrimary} />}
          onPress={props.onSignOut}
        />
        <SettingsRow
          testID="account-delete-account-row"
          title="Delete Account & Evidence"
          subtitle="Permanently deletes private photos and deactivates account"
          icon={<Trash2 size={18} color={palette.error} />}
          danger
          onPress={props.onOpenDeleteConfirm}
        />
      </VitalSurface>
    </>
  );
}
