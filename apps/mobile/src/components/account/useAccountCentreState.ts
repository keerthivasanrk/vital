import { useCallback, useState } from "react";
import type { ScientificRefItem } from "@/src/components/account/AccountCentreSheets";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import type { ThemeMode } from "@/src/theme/tokens";

export interface ExportSummaryState {
  readonly jobId: string;
  readonly displayName: string | null;
  readonly country: string | null;
  readonly measurementsCount: number;
  readonly mealsCount: number;
  readonly workoutsCount: number;
  readonly xpTransactionsCount: number;
}

export function useAccountCentreState() {
  const { signOut } = useAuth();
  const {
    modePreference,
    setModePreference,
    reducedMotion,
    setReducedMotionOverride,
    hapticsEnabled,
    setHapticsEnabled,
    hydrateFromAccountSettings,
  } = useTheme();
  const [privateAcct, setPrivateAcct] = useState(false);
  const [leaderboards, setLeaderboards] = useState(false);
  const [defaultPostVisibility, setDefaultPostVisibility] = useState("friends");
  const [allowMessagesFrom, setAllowMessagesFrom] = useState("chasers");
  const [noNumbersMode, setNoNumbersMode] = useState(false);
  const [hideWeightTrends, setHideWeightTrends] = useState(false);
  const [healthConsent, setHealthConsent] = useState(false);
  const [twoFA, setTwoFA] = useState(false);
  const [activeSessions, setActiveSessions] = useState(1);
  const [subPlan, setSubPlan] = useState("free");
  const [refs, setRefs] = useState<readonly ScientificRefItem[]>([]);
  const [showRefs, setShowRefs] = useState(false);
  const [showPwdSheet, setShowPwdSheet] = useState(false);
  const [updatingPwd, setUpdatingPwd] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quietHoursLabel, setQuietHoursLabel] = useState("22:30 – 07:00");
  const [exportSummary, setExportSummary] = useState<ExportSummaryState | null>(null);

  const loadAccount = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [ac, sub, refRes, consents, notifPrefs] = await Promise.all([
        vitalClient.getAccountCentre(),
        vitalClient.getSubscription(),
        vitalClient.getScientificReferences(),
        vitalClient.getConsents(),
        vitalClient.getNotificationPreferences?.().catch(() => null) ?? Promise.resolve(null),
      ]);
      if (notifPrefs?.quiet_hours_start && notifPrefs?.quiet_hours_end) {
        setQuietHoursLabel(`${notifPrefs.quiet_hours_start} – ${notifPrefs.quiet_hours_end}`);
      }
      hydrateFromAccountSettings({
        themePreference: ac.settings.theme_preference,
        reducedMotion: ac.settings.reduced_motion,
      });
      setPrivateAcct(ac.settings.is_private_account);
      setLeaderboards(ac.settings.show_on_leaderboards);
      setDefaultPostVisibility(ac.settings.default_post_visibility || "friends");
      setAllowMessagesFrom(ac.settings.allow_messages_from || "chasers");
      setNoNumbersMode(Boolean(ac.settings.no_numbers_mode));
      setHideWeightTrends(Boolean(ac.settings.hide_weight_trends));
      setTwoFA(ac.settings.two_factor_enabled);
      setActiveSessions(ac.security.active_sessions_count);
      setSubPlan(sub.plan_code);
      setRefs(refRes.references);
      const healthRow = consents.find((c) => c.consent_type === "health_data_processing");
      setHealthConsent(Boolean(healthRow?.granted));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load account details.");
    }
  }, [hydrateFromAccountSettings]);

  async function updateSetting(patch: Record<string, unknown>): Promise<void> {
    setErrorMsg(null);
    try {
      await vitalClient.updateSettings(patch);
      setStatusMsg("Settings saved.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update setting.");
    }
  }

  function selectThemeMode(mode: ThemeMode): void {
    setModePreference(mode);
    void updateSetting({ theme_preference: mode });
  }

  function toggleReducedMotion(enabled: boolean): void {
    setReducedMotionOverride(enabled);
    void updateSetting({ reduced_motion: enabled });
  }

  function toggleHaptics(enabled: boolean): void {
    setHapticsEnabled(enabled);
    setStatusMsg(enabled ? "Haptic feedback enabled." : "Haptic feedback disabled.");
  }

  function toggleNoNumbersMode(enabled: boolean): void {
    setNoNumbersMode(enabled);
    void updateSetting({ no_numbers_mode: enabled });
  }

  function toggleHideWeightTrends(enabled: boolean): void {
    setHideWeightTrends(enabled);
    void updateSetting({ hide_weight_trends: enabled });
  }

  function selectPostVisibility(visibility: string): void {
    setDefaultPostVisibility(visibility);
    void updateSetting({ default_post_visibility: visibility });
  }

  function selectAllowMessagesFrom(allowFrom: string): void {
    setAllowMessagesFrom(allowFrom);
    void updateSetting({ allow_messages_from: allowFrom });
  }

  async function toggleHealthConsent(granted: boolean): Promise<void> {
    setErrorMsg(null);
    const prev = healthConsent;
    setHealthConsent(granted);
    try {
      const res = await vitalClient.updateConsents("health_data_processing", granted);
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

  async function handleExportData(): Promise<void> {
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

  async function handleUpdatePassword(): Promise<void> {
    if (updatingPwd) return;
    setPwdError(null);
    setUpdatingPwd(true);
    try {
      await vitalClient.changePassword(curPwd, newPwd);
      setShowPwdSheet(false);
      setCurPwd("");
      setNewPwd("");
      setStatusMsg("Password updated.");
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setUpdatingPwd(false);
    }
  }

  async function confirmDeleteAccount(): Promise<void> {
    setDeleteError(null);
    setDeleting(true);
    try {
      await vitalClient.deleteMyAccount();
      setShowDeleteConfirm(false);
      await signOut();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleLogoutAllSessions(): Promise<void> {
    setErrorMsg(null);
    try {
      const res = await vitalClient.logoutAllSessions();
      setStatusMsg(`Revoked ${formatNumber(res.revoked_sessions)} refresh session(s).`);
      await loadAccount();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not revoke sessions.");
    }
  }

  return {
    signOut, themeMode: modePreference, selectThemeMode, reducedMotion, toggleReducedMotion,
    hapticsEnabled, toggleHaptics, noNumbersMode, toggleNoNumbersMode, hideWeightTrends,
    toggleHideWeightTrends, privateAcct, setPrivateAcct, leaderboards, setLeaderboards,
    defaultPostVisibility, selectPostVisibility, allowMessagesFrom, selectAllowMessagesFrom,
    healthConsent, twoFA, setTwoFA, activeSessions, subPlan, refs, showRefs, setShowRefs,
    showPwdSheet, setShowPwdSheet, updatingPwd, pwdError, setPwdError, showDeleteConfirm,
    setShowDeleteConfirm, deleting, deleteError, setDeleteError, curPwd, setCurPwd, newPwd,
    setNewPwd, statusMsg, setStatusMsg, errorMsg, quietHoursLabel, exportSummary, loadAccount, updateSetting,
    toggleHealthConsent, handleExportData, handleUpdatePassword, confirmDeleteAccount,
    handleLogoutAllSessions,
  };
}
