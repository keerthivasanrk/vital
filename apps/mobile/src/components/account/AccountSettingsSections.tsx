import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import {
  Bell,
  BookOpen,
  CreditCard,
  Download,
  HeartPulse,
  Layers,
  Lock,
  LogOut,
  Palette,
  Shield,
  Trash2,
  Vibrate,
} from "lucide-react-native";
import { SettingsRow } from "@/src/components/ui/SettingsRow";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatSubscriptionPlan, formatThemeMode } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { RADII, SPACING, type ThemeMode, TYPE } from "@/src/theme/tokens";

const THEME_MODES = ["system", "dark", "light"] as const;

interface AccountSettingsSectionsProps {
  readonly themeMode: ThemeMode;
  readonly onSelectThemeMode: (mode: ThemeMode) => void;
  readonly reducedMotion: boolean;
  readonly onToggleReducedMotion: (val: boolean) => void;
  readonly hapticsEnabled: boolean;
  readonly onToggleHaptics: (val: boolean) => void;
  readonly privateAcct: boolean;
  readonly onTogglePrivateAcct: (val: boolean) => void;
  readonly leaderboards: boolean;
  readonly onToggleLeaderboards: (val: boolean) => void;
  readonly twoFA: boolean;
  readonly onToggleTwoFA: (val: boolean) => void;
  readonly activeSessions: number;
  readonly subPlan: string;
  readonly healthConsent: boolean;
  readonly onToggleHealthConsent: (val: boolean) => void;
  readonly onOpenPassword: () => void;
  readonly onLogoutAllSessions: () => void;
  readonly onHealthInfo: () => void;
  readonly onNotificationsInfo: () => void;
  readonly onOpenRefs: () => void;
  readonly onSubscriptionInfo: () => void;
  readonly onExportData: () => void;
  readonly onSignOut: () => void;
  readonly onOpenDeleteConfirm: () => void;
  readonly onOpenDevGallery?: () => void;
}

export function AccountSettingsSections(props: AccountSettingsSectionsProps) {
  const { palette } = useTheme();
  const router = useRouter();

  return (
    <>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        APPEARANCE &amp; ACCESSIBILITY
      </Text>
      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={styles.sectionTitleRow}>
          <Palette size={17} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Theme</Text>
        </View>
        <View style={styles.chipRow}>
          {THEME_MODES.map((m) => {
            const active = props.themeMode === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Set theme to ${formatThemeMode(m)}`}
                onPress={() => props.onSelectThemeMode(m)}
                style={[
                  styles.chip,
                  { backgroundColor: active ? palette.accentLime : palette.surfaceElevated },
                ]}
              >
                <Text
                  style={[
                    TYPE.caption,
                    { color: active ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
                  ]}
                >
                  {formatThemeMode(m)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <SettingsRow
          title="Reduced Motion"
          subtitle="Minimize non-essential transitions"
          switchValue={props.reducedMotion}
          onSwitchChange={props.onToggleReducedMotion}
        />
        <SettingsRow
          title="Haptics Feedback"
          subtitle="Tactile responses on taps and completed missions"
          icon={<Vibrate size={18} color={palette.accentCyan} />}
          switchValue={props.hapticsEnabled}
          onSwitchChange={props.onToggleHaptics}
        />
      </VitalSurface>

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
          title="Notifications & Quiet Hours"
          icon={<Bell size={18} color={palette.accentCyan} />}
          valueText="22:30 – 07:00"
          onPress={props.onNotificationsInfo}
        />
        <SettingsRow
          title="Scientific Reference Registry"
          subtitle="WHO, ACSM, ICMR-NIN 2024, ISSN"
          icon={<BookOpen size={18} color={palette.accentAI} />}
          onPress={props.onOpenRefs}
        />
      </VitalSurface>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>MEMBERSHIP</Text>
      <VitalSurface>
        <SettingsRow
          title="Current Plan"
          subtitle="Plus (₹99/mo) · Pro (₹199/mo) · Annual plans available"
          icon={<CreditCard size={18} color={palette.accentLimeText} />}
          valueText={formatSubscriptionPlan(props.subPlan)}
          onPress={props.onSubscriptionInfo}
        />
      </VitalSurface>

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

const styles = StyleSheet.create({
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minWidth: 64,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
});
