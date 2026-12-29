import type { TokenPair } from "@/src/lib/api/authHealthTypes";
import { VitalHttpTransport } from "@/src/lib/api/httpClient";
import type {
  AccountDeletionConfirmResponse,
  AccountDeletionStatusResponse,
  ActiveSessionItem,
  BackupCodesRegenerateResponse,
  DeletionConfirmRequest,
  DeletionScheduleRequest,
  DpdpExportJobStatusResponse,
  DpdpExportResponse,
  LoginOrMfaResponse,
  MfaAwareLoginRequest,
  MfaLoginVerifyRequest,
  OtpRequestPayload,
  OtpRequestResponse,
  OtpVerifyConfirmResponse,
  OtpVerifyPayload,
  PasskeyChallengeOptionsResponse,
  PasskeyItem,
  PasskeyLoginOptionsRequest,
  PasskeyLoginVerifyRequest,
  PasskeyRegisterOptionsRequest,
  PasskeyRegisterVerifyRequest,
  ProviderExchangeRequest,
  StepUpRequest,
  StepUpResponse,
  TotpConfirmResponse,
  TotpDisableRequest,
  TotpSetupResponse,
} from "@/src/lib/api/securityPhase9Types";

export function createSecurityPhase9Methods(transport: VitalHttpTransport) {
  return {
    loginWithMfa(payload: MfaAwareLoginRequest) {
      return transport.request<LoginOrMfaResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    verifyMfaLogin(payload: MfaLoginVerifyRequest) {
      return transport.request<TokenPair>("/auth/login/mfa", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    requestStepUp(payload: StepUpRequest) {
      return transport.request<StepUpResponse>("/auth/step-up", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    requestOtpChallenge(payload: OtpRequestPayload) {
      return transport.request<OtpRequestResponse>("/auth/otp/request", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    verifyOtpChallenge(payload: OtpVerifyPayload) {
      return transport.request<TokenPair | OtpVerifyConfirmResponse>("/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    exchangeExternalProvider(payload: ProviderExchangeRequest) {
      return transport.request<TokenPair>("/auth/provider/exchange", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    beginPasskeyRegistration(payload: PasskeyRegisterOptionsRequest = {}) {
      return transport.request<PasskeyChallengeOptionsResponse>("/auth/passkeys/register/options", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    completePasskeyRegistration(payload: PasskeyRegisterVerifyRequest) {
      return transport.request<PasskeyItem>("/auth/passkeys/register/verify", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    beginPasskeyLogin(payload: PasskeyLoginOptionsRequest = {}) {
      return transport.request<PasskeyChallengeOptionsResponse>("/auth/passkeys/login/options", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    completePasskeyLogin(payload: PasskeyLoginVerifyRequest) {
      return transport.request<TokenPair>("/auth/passkeys/login/verify", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    listPasskeys() {
      return transport.request<readonly PasskeyItem[]>("/users/me/passkeys");
    },

    revokePasskey(passkeyId: string) {
      return transport.request<{ readonly passkey_id: string; readonly revoked: boolean }>(
        `/users/me/passkeys/${encodeURIComponent(passkeyId)}`,
        { method: "DELETE" }
      );
    },

    listActiveSessions() {
      return transport.request<readonly ActiveSessionItem[]>("/users/me/sessions");
    },

    revokeSession(sessionId: string) {
      return transport.request<{ readonly session_id: string; readonly revoked: boolean }>(
        `/users/me/sessions/${encodeURIComponent(sessionId)}`,
        { method: "DELETE" }
      );
    },

    revokeDevice(deviceId: string) {
      return transport.request<{
        readonly device_id: string;
        readonly is_revoked: boolean;
        readonly revoked_at: string;
      }>(`/users/me/devices/${encodeURIComponent(deviceId)}`, { method: "DELETE" });
    },

    setupTotp() {
      return transport.request<TotpSetupResponse>("/users/me/2fa/totp/setup", {
        method: "POST",
      });
    },

    confirmTotp(code: string) {
      return transport.request<TotpConfirmResponse>("/users/me/2fa/totp/confirm", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
    },

    disableTotp(payload: TotpDisableRequest) {
      return transport.request<{ readonly enabled: boolean; readonly disabled: boolean }>(
        "/users/me/2fa/totp/disable",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },

    regenerateBackupCodes(code: string) {
      return transport.request<BackupCodesRegenerateResponse>(
        "/users/me/2fa/backup-codes/regenerate",
        {
          method: "POST",
          body: JSON.stringify({ code }),
        }
      );
    },

    exportMyData() {
      return transport.request<DpdpExportResponse>("/privacy/export", {
        method: "POST",
      });
    },

    getExportStatus(jobId: string) {
      return transport.request<DpdpExportJobStatusResponse>(
        `/privacy/export/${encodeURIComponent(jobId)}`
      );
    },

    downloadExportBundle(jobId: string) {
      return transport.request<Record<string, unknown>>(
        `/privacy/export/${encodeURIComponent(jobId)}/download`
      );
    },

    requestAccountDeletion(payload: DeletionScheduleRequest = {}) {
      return transport.request<AccountDeletionStatusResponse>("/privacy/account/request", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },

    cancelScheduledDeletion() {
      return transport.request<AccountDeletionStatusResponse>("/privacy/account/cancel-erasure", {
        method: "POST",
      });
    },

    getAccountDeletionStatus() {
      return transport.request<AccountDeletionStatusResponse>("/privacy/account/status");
    },

    deleteMyAccount(payload?: DeletionConfirmRequest) {
      return transport.request<AccountDeletionConfirmResponse>("/privacy/account", {
        method: "DELETE",
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
    },
  };
}
