import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import {
  Bell,
  BookOpen,
  CreditCard,
  Download,
  HeartPulse,
  Lock,
  LogOut,
  Palette,
  Shield,
  Trash2,
} from "lucide-react-native";
import { SettingsRow } from "@/src/components/ui/SettingsRow";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export default function AccountCentreScreen() {
  const { signOut } = useAuth();
  const { palette, modePreference, setModePreference, reducedMotion, setReducedMotionOverride } =
    useTheme();

  const [privateAcct, setPrivateAcct] = useState(false);
  const [leaderboards, setLeaderboards] = useState(false);
  const [healthConsent, setHealthConsent] = useState(true);
  const [twoFA, setTwoFA] = useState(false);
  const [activeSessions, setActiveSessions] = useState(1);
  const [subPlan, setSubPlan] = useState("free");
  const [refs, setRefs] = useState<Array<{ id: string; source: string; publication_year: number; mapped_rule: string }>>([]);
  const [showRefs, setShowRefs] = useState(false);
  const [showPwdSheet, setShowPwdSheet] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportSummary, setExportSummary] = useState<{
    jobId: string;
    displayName: string | null;
    country: string | null;
    measurementsCount: number;
    mealsCount: number;
    workoutsCount: number;
    xpTransactionsCount: number;
  } | null>(null);

  const loadAccount = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [ac, sub, refRes, consents] = await Promise.all([
        vitalClient.getAccountCentre(),
        vitalClient.getSubscription(),
        vitalClient.getScientificReferences(),
        vitalClient.getConsents(),
      ]);
      setPrivateAcct(ac.settings.is_private_account);
      setLeaderboards(ac.settings.show_on_leaderboards);
      setTwoFA(ac.settings.two_factor_enabled);
      setActiveSessions(ac.security.active_sessions_count);
      setSubPlan(sub.plan_code);
      setRefs(refRes.references);
      const healthRow = consents.find((c) => c.consent_type === "health_data_processing");
      if (healthRow) {
        setHealthConsent(healthRow.granted);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load account details.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAccount();
    }, [loadAccount])
  );

  async function updateSetting(patch: Record<string, unknown>) {
    setErrorMsg(null);
    try {
      await vitalClient.updateSettings(patch);
      setStatusMsg("Settings saved.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update setting.");
    }
  }

  async function toggleHealthConsent(granted: boolean) {
    setErrorMsg(null);
    const prev = healthConsent;
    setHealthConsent(granted);
    try {
      const res = await vitalClient.updateConsent("health_data_processing", granted);
      setHealthConsent(res.granted);
      setStatusMsg(
        res.granted
          ? "DPDP health-data processing consent granted."
          : "DPDP health-data processing consent revoked."
      );
    } catch (err) {
      setHealthConsent(prev);
      setErrorMsg(err instanceof Error ? err.message : "Could not update DPDP consent.");
    }
  }

  async function handleExportData() {
    setErrorMsg(null);
    try {
      const res = await vitalClient.exportMyData();
      setStatusMsg(`Data export ready (Job ${res.export_job_id.slice(0, 8)}).`);
      if (res.data) {
        setExportSummary({
          jobId: res.export_job_id,
          displayName: res.data.profile?.display_name ?? null,
          country: res.data.profile?.country ?? null,
          measurementsCount: res.data.measurements_count ?? 0,
          mealsCount: res.data.meals_count ?? 0,
          workoutsCount: res.data.workouts_count ?? 0,
          xpTransactionsCount: res.data.xp_transactions_count ?? 0,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not export data.");
    }
  }

  async function confirmDeleteAccount() {
    setErrorMsg(null);
    setDeleting(true);
    try {
      await vitalClient.deleteMyAccount();
      setShowDeleteConfirm(false);
      await signOut();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.background }} contentContainerStyle={styles.scroll}>
      {errorMsg ? (
        <VitalSurface style={{ borderColor: palette.error, borderWidth: 1 }}>
          <Text style={[TYPE.secondary, { color: palette.error }]}>{errorMsg}</Text>
        </VitalSurface>
      ) : null}
      {statusMsg ? <Text style={[TYPE.secondary, { color: palette.success }]}>{statusMsg}</Text> : null}

      {/* Appearance & Theme */}
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>APPEARANCE &amp; ACCESSIBILITY</Text>
      <VitalSurface style={{ gap: SPACING.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Palette size={17} color={palette.accentLime} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Theme</Text>
        </View>
        <View style={styles.chipRow}>
          {(["system", "dark", "light"] as const).map((m) => (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityLabel={`Set theme to ${m}`}
              onPress={() => {
                setModePreference(m);
                updateSetting({ theme_preference: m });
              }}
              style={[
                styles.chip,
                { backgroundColor: modePreference === m ? palette.accentLime : palette.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  { color: modePreference === m ? palette.accentLimeInk : palette.textPrimary, fontWeight: "700" },
                ]}
              >
                {m.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
        <SettingsRow
          title="Reduced Motion"
          subtitle="Minimize non-essential transitions"
          switchValue={reducedMotion}
          onSwitchChange={(v) => {
            setReducedMotionOverride(v);
            updateSetting({ reduced_motion: v });
          }}
        />
      </VitalSurface>

      {/* Privacy */}
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>PRIVACY</Text>
      <VitalSurface>
        <SettingsRow
          title="Private Account"
          subtitle="Only approved chasers view your Pulse posts"
          icon={<Lock size={18} color={palette.accentCyan} />}
          switchValue={privateAcct}
          onSwitchChange={(v) => {
            setPrivateAcct(v);
            updateSetting({ is_private_account: v });
          }}
        />
        <SettingsRow
          title="Show on Leaderboards"
          subtitle="Opt in/out of category rankings"
          icon={<Shield size={18} color={palette.accentLime} />}
          switchValue={leaderboards}
          onSwitchChange={(v) => {
            setLeaderboards(v);
            updateSetting({ show_on_leaderboards: v });
          }}
        />
      </VitalSurface>

      {/* Security */}
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SECURITY</Text>
      <VitalSurface>
        <SettingsRow
          title="Two-Factor Authentication"
          subtitle="Extra verification for sensitive actions"
          switchValue={twoFA}
          onSwitchChange={(v) => {
            setTwoFA(v);
            updateSetting({ two_factor_enabled: v });
          }}
        />
        <SettingsRow
          title="Change Password"
          onPress={() => setShowPwdSheet(true)}
        />
        <SettingsRow
          title="Logout All Other Devices"
          valueText={`${activeSessions} active`}
          onPress={async () => {
            setErrorMsg(null);
            try {
              const res = await vitalClient.logoutAllSessions();
              setStatusMsg(`Revoked ${res.revoked_sessions} refresh session(s).`);
              await loadAccount();
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : "Could not revoke sessions.");
            }
          }}
        />
      </VitalSurface>

      {/* Health Data, Permissions & Scientific Basis */}
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>HEALTH DATA &amp; EVIDENCE</Text>
      <VitalSurface>
        <SettingsRow
          title="Health Connect / Apple Health"
          subtitle="Granular activity & sleep sync permissions"
          icon={<HeartPulse size={18} color={palette.accentLime} />}
          valueText="On-Demand"
          onPress={() => setStatusMsg("Health permissions are requested only when connecting sensors.")}
        />
        <SettingsRow
          title="Notifications & Quiet Hours"
          icon={<Bell size={18} color={palette.accentCyan} />}
          valueText="22:30 – 07:00"
          onPress={() => setStatusMsg("Quiet hours active from 22:30 to 07:00.")}
        />
        <SettingsRow
          title="Scientific Reference Registry"
          subtitle="WHO, ACSM, ICMR-NIN 2024, ISSN"
          icon={<BookOpen size={18} color={palette.accentAI} />}
          onPress={() => setShowRefs(true)}
        />
      </VitalSurface>

      {/* Membership */}
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>MEMBERSHIP</Text>
      <VitalSurface>
        <SettingsRow
          title="Current Plan"
          subtitle="Plus (₹99/mo) · Pro (₹199/mo) · Annual plans available"
          icon={<CreditCard size={18} color={palette.accentLime} />}
          valueText={subPlan.toUpperCase()}
          onPress={() => setStatusMsg("Manage subscriptions via Google Play / Apple IAP / Razorpay.")}
        />
      </VitalSurface>

      {/* DPDP Data & Account Controls */}
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>DATA &amp; PRIVACY (DPDP)</Text>
      <VitalSurface>
        <SettingsRow
          title="Health Data Processing (DPDP)"
          subtitle="Consent for measurements, meals, workouts &amp; private verification"
          icon={<Shield size={18} color={palette.accentLime} />}
          switchValue={healthConsent}
          onSwitchChange={toggleHealthConsent}
        />
        <SettingsRow
          title="Export My Data"
          subtitle="Portable JSON export of profile, meals, workouts, XP"
          icon={<Download size={18} color={palette.accentCyan} />}
          onPress={handleExportData}
        />
        <SettingsRow
          title="Sign Out"
          icon={<LogOut size={18} color={palette.textPrimary} />}
          onPress={signOut}
        />
        <SettingsRow
          title="Delete Account & Evidence"
          subtitle="Permanently deletes private photos and deactivates account"
          icon={<Trash2 size={18} color={palette.error} />}
          danger
          onPress={() => setShowDeleteConfirm(true)}
        />
      </VitalSurface>

      {exportSummary ? (
        <VitalSurface elevated style={{ gap: 6 }}>
          <Text style={[TYPE.caption, { color: palette.accentCyan }]}>
            DPDP DATA EXPORT SUMMARY · JOB {exportSummary.jobId.slice(0, 8)}
          </Text>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {exportSummary.displayName ?? "Athlete"} ({exportSummary.country ?? "IN"})
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Measurements: {exportSummary.measurementsCount} · Meals: {exportSummary.mealsCount} · Workouts:{" "}
            {exportSummary.workoutsCount} · XP Transactions: {exportSummary.xpTransactionsCount}
          </Text>
        </VitalSurface>
      ) : null}

      <VitalBottomSheet visible={showRefs} onClose={() => setShowRefs(false)} title="Scientific Reference Registry">
        {refs.map((r) => (
          <VitalSurface key={r.id} elevated style={{ gap: 4 }}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {r.source} ({r.publication_year})
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{r.mapped_rule}</Text>
          </VitalSurface>
        ))}
      </VitalBottomSheet>

      <VitalBottomSheet visible={showPwdSheet} onClose={() => setShowPwdSheet(false)} title="Change Password">
        <VitalInput label="Current Password" value={curPwd} onChangeText={setCurPwd} secureTextEntry />
        <VitalInput label="New Password" value={newPwd} onChangeText={setNewPwd} secureTextEntry />
        <VitalButton
          label="Update Password"
          onPress={async () => {
            setErrorMsg(null);
            try {
              await vitalClient.changePassword(curPwd, newPwd);
              setShowPwdSheet(false);
              setCurPwd("");
              setNewPwd("");
              setStatusMsg("Password updated.");
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : "Could not update password.");
            }
          }}
        />
      </VitalBottomSheet>

      <VitalBottomSheet
        visible={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        title="Delete Account & Evidence?"
        subtitle="DPDP Act permanent erasure request"
      >
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          This will permanently purge your private camera verification evidence and deactivate your VITAL account, profile, meals, and workout records. This action cannot be undone.
        </Text>
        <VitalButton
          label="Permanently Delete Account"
          variant="danger"
          loading={deleting}
          onPress={confirmDeleteAccount}
        />
        <VitalButton
          label="Cancel"
          variant="secondary"
          disabled={deleting}
          onPress={() => setShowDeleteConfirm(false)}
        />
      </VitalBottomSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.xl, gap: SPACING.md, paddingBottom: 40 },
  chipRow: { flexDirection: "row", gap: 8 },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    justifyContent: "center",
    alignItems: "center",
  },
});
