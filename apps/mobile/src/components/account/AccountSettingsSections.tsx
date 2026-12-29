import React from "react";
import { Text } from "react-native";
import { useRouter } from "expo-router";
import {
  Bell,
  BookOpen,
  Download,
  HeartPulse,
  Layers,
  LayoutGrid,
  Lock,
  LogOut,
  Shield,
  Trash2,
} from "lucide-react-native";
import { AccountAppearanceSection } from "@/src/components/account/AccountAppearanceSection";
import { AccountMarketplaceSection } from "@/src/components/account/AccountMarketplaceSection";
import { AccountSocialPrivacySection } from "@/src/components/account/AccountSocialPrivacySection";
import { SettingsRow } from "@/src/components/ui/SettingsRow";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import { type ThemeMode, TYPE } from "@/src/theme/tokens";

interface AccountSettingsSectionsProps {
  readonly themeMode: ThemeMode;
  readonly onSelectThemeMode: (mode: ThemeMode) => void;
  readonly reducedMotion: boolean;
  readonly onToggleReducedMotion: (val: boolean) => void;
  readonly hapticsEnabled: boolean;
  readonly onToggleHaptics: (val: boolean) => void;
  readonly noNumbersMode?: boolean;
  readonly onToggleNoNumbersMode?: (val: boolean) => void;
  readonly hideWeightTrends?: boolean;
  readonly onToggleHideWeightTrends?: (val: boolean) => void;
  readonly privateAcct: boolean;
  readonly onTogglePrivateAcct: (val: boolean) => void;
  readonly leaderboards: boolean;
  readonly onToggleLeaderboards: (val: boolean) => void;
  readonly defaultPostVisibility?: string;
  readonly onSelectDefaultPostVisibility?: (val: string) => void;
  readonly allowMessagesFrom?: string;
  readonly onSelectAllowMessagesFrom?: (val: string) => void;
  readonly onOpenModerationStatus?: () => void;
  readonly twoFA: boolean;
  readonly onToggleTwoFA: (val: boolean) => void;
  readonly activeSessions: number;
  readonly subPlan: string;
  readonly healthConsent: boolean;
  readonly onToggleHealthConsent: (val: boolean) => void;
  readonly onOpenPassword: () => void;
  readonly onLogoutAllSessions: () => void;
  readonly onHealthInfo: () => void;
  readonly quietHoursLabel?: string;
  readonly onOpenNotifications?: () => void;
  readonly onNotificationsInfo?: () => void;
  readonly onOpenWidgets?: () => void;
  readonly onOpenRefs?: () => void;
  readonly onOpenPlans?: () => void;
  readonly onOpenCoaches?: () => void;
  readonly onOpenCoachHub?: () => void;
  readonly onSubscriptionInfo?: () => void;
  readonly onExportData: () => void;
  readonly onSignOut: () => void;
  readonly onOpenDeleteConfirm: () => void;
  readonly onOpenDevGallery?: () => void;
}

export function AccountSettingsSections(props: AccountSettingsSectionsProps) {
  const { palette } = useTheme();
  const router = useRouter();
  const handleOpenRefs = props.onOpenRefs ?? (() => router.push("/scientific-references"));
  const handleOpenNotifications =
    props.onOpenNotifications ?? props.onNotificationsInfo ?? (() => router.push("/notifications"));
  const handleOpenWidgets = props.onOpenWidgets ?? (() => router.push("/widgets-preview"));

  return (
    <>
      <AccountAppearanceSection
        themeMode={props.themeMode}
        onSelectThemeMode={props.onSelectThemeMode}
        reducedMotion={props.reducedMotion}
        onToggleReducedMotion={props.onToggleReducedMotion}
        hapticsEnabled={props.hapticsEnabled}
        onToggleHaptics={props.onToggleHaptics}
        noNumbersMode={props.noNumbersMode}
        onToggleNoNumbersMode={props.onToggleNoNumbersMode}
        hideWeightTrends={props.hideWeightTrends}
        onToggleHideWeightTrends={props.onToggleHideWeightTrends}
      />

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>PRIVACY</Text>
      <VitalSurface>
        <SettingsRow
          title="Private Account"
          subtitle="Only approved chasers view your Pulse posts"
          icon={<Lock size={18} color={palette.accentCyan} />}
          switchValue={props.privateAcct}
          onSwitchChange={props.onTogglePrivateAcct}
        />
        <SettingsRow
          title="Show on Leaderboards"
          subtitle="Opt in/out of category rankings"
          icon={<Shield size={18} color={palette.accentLimeText} />}
          switchValue={props.leaderboards}
          onSwitchChange={props.onToggleLeaderboards}
        />
      </VitalSurface>

      {props.onSelectDefaultPostVisibility && props.onSelectAllowMessagesFrom ? (
        <AccountSocialPrivacySection
          defaultPostVisibility={props.defaultPostVisibility ?? "friends"}
          onSelectDefaultPostVisibility={props.onSelectDefaultPostVisibility}
          allowMessagesFrom={props.allowMessagesFrom ?? "chasers"}
          onSelectAllowMessagesFrom={props.onSelectAllowMessagesFrom}
          onOpenModerationStatus={
            props.onOpenModerationStatus ?? (() => router.push("/moderation-status"))
          }
        />
      ) : null}

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SECURITY</Text>
      <VitalSurface>
        <SettingsRow
          title="Two-Factor Authentication"
          subtitle="Extra verification for sensitive actions"
          switchValue={props.twoFA}
          onSwitchChange={props.onToggleTwoFA}
        />
        <SettingsRow title="Change Password" onPress={props.onOpenPassword} />
        <SettingsRow
          title="Logout All Other Devices"
          valueText={`${formatNumber(props.activeSessions)} active`}
          onPress={props.onLogoutAllSessions}
        />
      </VitalSurface>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        HEALTH DATA &amp; EVIDENCE
      </Text>
      <VitalSurface>
        <SettingsRow
          title="Health Connect / Apple Health"
          subtitle="Granular activity & sleep sync permissions"
          icon={<HeartPulse size={18} color={palette.accentLimeText} />}
          valueText="On-Demand"
          onPress={props.onHealthInfo}
        />
        <SettingsRow
          testID="account-notifications-row"
          title="Notifications & Quiet Hours"
          subtitle="Adaptive cadence, tone, daily cap & smart suppression"
          icon={<Bell size={18} color={palette.accentCyan} />}
          valueText={props.quietHoursLabel ?? "22:30 – 07:00"}
          onPress={handleOpenNotifications}
        />
        <SettingsRow
          testID="account-widgets-row"
          title="Widgets & Live Activities"
          subtitle="Home widgets & Lock-Screen Live Activity previews"
          icon={<LayoutGrid size={18} color={palette.accentAI} />}
          valueText="Preview"
          onPress={handleOpenWidgets}
        />
        <SettingsRow
          title="Scientific Reference Registry"
          subtitle="WHO, ACSM, ICMR-NIN 2024, ISSN"
          icon={<BookOpen size={18} color={palette.accentAI} />}
          onPress={handleOpenRefs}
        />
      </VitalSurface>

      <AccountMarketplaceSection
        subPlan={props.subPlan}
        onOpenPlans={props.onOpenPlans ?? (() => router.push("/plans"))}
        onOpenCoaches={props.onOpenCoaches ?? (() => router.push("/coaches"))}
        onOpenCoachHub={props.onOpenCoachHub ?? (() => router.push("/coach-hub"))}
      />

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        DATA &amp; PRIVACY (DPDP)
      </Text>
      <VitalSurface>
        <SettingsRow
          title="Health Data Processing (DPDP)"
          subtitle="Consent for measurements, meals, workouts & private verification"
          icon={<Shield size={18} color={palette.accentLimeText} />}
          switchValue={props.healthConsent}
          onSwitchChange={props.onToggleHealthConsent}
        />
        <SettingsRow
          title="Export My Data"
          subtitle="Portable JSON export of profile, meals, workouts, XP"
          icon={<Download size={18} color={palette.accentCyan} />}
          onPress={props.onExportData}
        />
        <SettingsRow
          title="Sign Out"
          icon={<LogOut size={18} color={palette.textPrimary} />}
          onPress={props.onSignOut}
        />
        <SettingsRow
          title="Delete Account & Evidence"
          subtitle="Permanently deletes private photos and deactivates account"
          icon={<Trash2 size={18} color={palette.error} />}
          danger
          onPress={props.onOpenDeleteConfirm}
        />
      </VitalSurface>

      {__DEV__ ? (
        <>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>DEVELOPER</Text>
          <VitalSurface>
            <SettingsRow
              title="Aura Component Gallery"
              subtitle="Inspect Aura tokens, states, and 200% font preview"
              icon={<Layers size={18} color={palette.accentAI} />}
              onPress={props.onOpenDevGallery ?? (() => router.push("/dev-gallery"))}
            />
          </VitalSurface>
        </>
      ) : null}
    </>
  );
}
