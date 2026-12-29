import { useCallback, useState } from "react";
import { Share } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useAuth } from "@/src/context/AuthContext";
import {
  type AccountDeletionStatusResponse,
  type ConsentRecord,
  type DeletionReasonCode,
  type DpdpExportResponse,
  vitalClient,
} from "@/src/lib/api";

export function usePrivacyLedgerState() {
  const { signOut } = useAuth();
  const [consents, setConsents] = useState<readonly ConsentRecord[]>([]);
  const [updatingConsent, setUpdatingConsent] = useState<string | null>(null);
  const [exportJob, setExportJob] = useState<DpdpExportResponse | null>(null);
  const [exporting, setExporting] = useState(false);
  const [sharingExport, setSharingExport] = useState(false);
  const [deletionStatus, setDeletionStatus] = useState<AccountDeletionStatusResponse | null>(null);
  const [reasonCode, setReasonCode] = useState<DeletionReasonCode>("privacy_preference");
  const [stepUpPassword, setStepUpPassword] = useState("");
  const [stepUpCode, setStepUpCode] = useState("");
  const [stepUpError, setStepUpError] = useState<string | null>(null);
  const [busyDeletionAction, setBusyDeletionAction] = useState<
    "schedule" | "cancel" | "immediate" | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLedger = useCallback(async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const [consentRows, delRes] = await Promise.all([
        vitalClient.getConsents(),
        vitalClient.getAccountDeletionStatus(),
      ]);
      setConsents(consentRows);
      setDeletionStatus(delRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load DPDP privacy ledger.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function toggleConsent(consentType: string, nextGranted: boolean): Promise<void> {
    if (updatingConsent) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const previous = consents;
    const nowIso = new Date().toISOString();
    setUpdatingConsent(consentType);
    setConsents((prev) => {
      const exists = prev.some((c) => c.consent_type === consentType);
      const patched: ConsentRecord = {
        consent_type: consentType,
        policy_version: "2025.1",
        granted: nextGranted,
        required: consentType === "health_data_processing",
        granted_at: nextGranted ? nowIso : undefined,
        revoked_at: nextGranted ? null : nowIso,
      };
      return exists
        ? prev.map((c) => (c.consent_type === consentType ? { ...c, ...patched } : c))
        : [...prev, patched];
    });

    try {
      const updated = await vitalClient.updateConsents(consentType, nextGranted);
      setConsents((prev) => {
        const exists = prev.some((c) => c.consent_type === consentType);
        return exists
          ? prev.map((c) => (c.consent_type === consentType ? { ...c, ...updated } : c))
          : [...prev, updated];
      });
      setStatusMsg(
        updated.granted
          ? "Consent granted and recorded in your DPDP ledger."
          : "Consent withdrawn immediately."
      );
    } catch (err) {
      setConsents(previous);
      setErrorMsg(err instanceof Error ? err.message : "Could not update DPDP consent.");
    } finally {
      setUpdatingConsent(null);
    }
  }

  async function handleGenerateExport(): Promise<void> {
    if (exporting) return;
    setExporting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      let res = await vitalClient.exportMyData();
      if (res.status !== "completed") {
        const statusRes = await vitalClient.getExportStatus(res.export_job_id);
        res = {
          ...res,
          status: statusRes.status,
          download_expires_at: statusRes.download_expires_at,
          download_url: statusRes.download_url,
          completed_at: statusRes.completed_at,
        };
      }
      if (!res.data && res.status === "completed") {
        const bundle = await vitalClient.downloadExportBundle(res.export_job_id).catch(() => null);
        if (bundle) {
          res = { ...res, data: bundle as DpdpExportResponse["data"] };
        }
      }
      setExportJob(res);
      setStatusMsg("Portable DPDP data export ready.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate data export.");
    } finally {
      setExporting(false);
    }
  }

  async function handleShareExport(): Promise<void> {
    if (sharingExport || !exportJob) return;
    setSharingExport(true);
    setErrorMsg(null);
    try {
      const payload =
        exportJob.data ??
        (await vitalClient
          .downloadExportBundle(exportJob.export_job_id)
          .catch(() => ({ export_job_id: exportJob.export_job_id })));
      const serialized = JSON.stringify(payload, null, 2);
      const outFile = new File(Paths.cache, "vital-dpdp-export.json");
      outFile.create({ overwrite: true });
      await outFile.write(serialized);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(outFile.uri, {
          mimeType: "application/json",
          dialogTitle: "Share VITAL DPDP Data Export",
        });
      } else {
        await Share.share({ message: serialized, title: "vital-dpdp-export.json" });
      }
      setStatusMsg("Saved vital-dpdp-export.json for sharing.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not share DPDP export.");
    } finally {
      setSharingExport(false);
    }
  }

  function buildStepUpCredentials(): {
    readonly password?: string;
    readonly code?: string;
    readonly reason_code: DeletionReasonCode;
  } | null {
    const pwd = stepUpPassword.trim();
    const mfa = stepUpCode.trim();
    if (!pwd && !mfa) {
      setStepUpError("Enter your account password or a 2FA code to verify this request.");
      return null;
    }
    setStepUpError(null);
    return {
      ...(pwd ? { password: pwd } : {}),
      ...(mfa ? { code: mfa } : {}),
      reason_code: reasonCode,
    };
  }

  async function handleScheduleDeletion(): Promise<void> {
    if (busyDeletionAction) return;
    const creds = buildStepUpCredentials();
    if (!creds) return;
    setBusyDeletionAction("schedule");
    setErrorMsg(null);
    try {
      const next = await vitalClient.requestAccountDeletion(creds);
      setDeletionStatus(next);
      setStepUpPassword("");
      setStepUpCode("");
      setStatusMsg("Account erasure scheduled for the cooling-off window.");
    } catch (err) {
      setStepUpError(err instanceof Error ? err.message : "Could not schedule deletion.");
    } finally {
      setBusyDeletionAction(null);
    }
  }

  async function handleCancelScheduledDeletion(): Promise<void> {
    if (busyDeletionAction) return;
    setBusyDeletionAction("cancel");
    setErrorMsg(null);
    setStepUpError(null);
    try {
      const next = await vitalClient.cancelScheduledDeletion();
      setDeletionStatus(next);
      setStatusMsg("Scheduled erasure cancelled — your account remains active.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not cancel scheduled deletion.");
    } finally {
      setBusyDeletionAction(null);
    }
  }

  async function handleConfirmImmediateDeletion(): Promise<void> {
    if (busyDeletionAction) return;
    const creds = buildStepUpCredentials();
    if (!creds) return;
    setBusyDeletionAction("immediate");
    setErrorMsg(null);
    try {
      const res = await vitalClient.deleteMyAccount({ ...creds, require_step_up: true });
      setDeletionStatus((prev) => ({
        deletion_job_id: res.deletion_job_id,
        status: res.status,
        scheduled_purge_at: null,
        cancelled_at: null,
        purged_at: res.purged_at ?? new Date().toISOString(),
        step_up_verified: Boolean(res.step_up_verified ?? true),
        reason_code: creds.reason_code,
        requested_at: prev?.requested_at ?? null,
        retention_notice: res.retention_notice ?? prev?.retention_notice ?? "",
      }));
      setStepUpPassword("");
      setStepUpCode("");
      setStatusMsg("Account erasure completed under DPDP Act 2023.");
      await signOut();
    } catch (err) {
      setStepUpError(err instanceof Error ? err.message : "Could not complete immediate erasure.");
    } finally {
      setBusyDeletionAction(null);
    }
  }

  return {
    consents, updatingConsent, exportJob, exporting, sharingExport, deletionStatus,
    reasonCode, setReasonCode, stepUpPassword, setStepUpPassword, stepUpCode, setStepUpCode,
    stepUpError, busyDeletionAction, loading, statusMsg, errorMsg, loadLedger, toggleConsent,
    handleGenerateExport, handleShareExport, handleScheduleDeletion,
    handleCancelScheduledDeletion, handleConfirmImmediateDeletion,
  };
}
