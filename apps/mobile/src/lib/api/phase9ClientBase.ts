import { VitalPhase8ClientBase } from "@/src/lib/api/phase8ClientBase";
import { createSecurityPhase9Methods } from "@/src/lib/api/securityPhase9";
import { createTelemetryPhase10Methods } from "@/src/lib/api/telemetryPhase10";

export class VitalPhase9ClientBase extends VitalPhase8ClientBase {
  protected readonly securityPhase9 = createSecurityPhase9Methods(this.transport);
  protected readonly telemetryPhase10 = createTelemetryPhase10Methods(this.transport);

  loginWithMfa = this.securityPhase9.loginWithMfa;
  verifyMfaLogin = this.securityPhase9.verifyMfaLogin;
  requestStepUp = this.securityPhase9.requestStepUp;
  requestOtpChallenge = this.securityPhase9.requestOtpChallenge;
  verifyOtpChallenge = this.securityPhase9.verifyOtpChallenge;
  exchangeExternalProvider = this.securityPhase9.exchangeExternalProvider;

  beginPasskeyRegistration = this.securityPhase9.beginPasskeyRegistration;
  completePasskeyRegistration = this.securityPhase9.completePasskeyRegistration;
  beginPasskeyLogin = this.securityPhase9.beginPasskeyLogin;
  completePasskeyLogin = this.securityPhase9.completePasskeyLogin;
  listPasskeys = this.securityPhase9.listPasskeys;
  revokePasskey = this.securityPhase9.revokePasskey;

  listActiveSessions = this.securityPhase9.listActiveSessions;
  revokeSession = this.securityPhase9.revokeSession;
  revokeDevice = this.securityPhase9.revokeDevice;

  setupTotp = this.securityPhase9.setupTotp;
  confirmTotp = this.securityPhase9.confirmTotp;
  disableTotp = this.securityPhase9.disableTotp;
  regenerateBackupCodes = this.securityPhase9.regenerateBackupCodes;

  exportMyData = this.securityPhase9.exportMyData;
  getExportStatus = this.securityPhase9.getExportStatus;
  downloadExportBundle = this.securityPhase9.downloadExportBundle;
  requestAccountDeletion = this.securityPhase9.requestAccountDeletion;
  cancelScheduledDeletion = this.securityPhase9.cancelScheduledDeletion;
  getAccountDeletionStatus = this.securityPhase9.getAccountDeletionStatus;
  deleteMyAccount = this.securityPhase9.deleteMyAccount;

  getTelemetryConsentStatus = this.telemetryPhase10.getTelemetryConsentStatus;
  ingestTelemetryEvent = this.telemetryPhase10.ingestTelemetryEvent;
  submitWellbeingPulse = this.telemetryPhase10.submitWellbeingPulse;
}
