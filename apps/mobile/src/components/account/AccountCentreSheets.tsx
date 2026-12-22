import React from "react";
import { Text } from "react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { ScientificReferenceItem } from "@/src/lib/api";
import { formatReviewStatus } from "@/src/lib/copy";
import { TYPE } from "@/src/theme/tokens";

export type ScientificRefItem = ScientificReferenceItem;

interface AccountCentreSheetsProps {
  readonly showRefs: boolean;
  readonly onCloseRefs: () => void;
  readonly refs: readonly ScientificRefItem[];
  readonly onReloadRefs: () => void;
  readonly showPwdSheet: boolean;
  readonly onClosePwdSheet: () => void;
  readonly curPwd: string;
  readonly onChangeCurPwd: (val: string) => void;
  readonly newPwd: string;
  readonly onChangeNewPwd: (val: string) => void;
  readonly pwdError: string | null;
  readonly updatingPwd: boolean;
  readonly onUpdatePassword: () => void;
  readonly showDeleteConfirm: boolean;
  readonly onCloseDeleteConfirm: () => void;
  readonly deleting: boolean;
  readonly deleteError: string | null;
  readonly onConfirmDelete: () => void;
}

export function AccountCentreSheets({
  showRefs,
  onCloseRefs,
  refs,
  onReloadRefs,
  showPwdSheet,
  onClosePwdSheet,
  curPwd,
  onChangeCurPwd,
  newPwd,
  onChangeNewPwd,
  pwdError,
  updatingPwd,
  onUpdatePassword,
  showDeleteConfirm,
  onCloseDeleteConfirm,
  deleting,
  deleteError,
  onConfirmDelete,
}: AccountCentreSheetsProps) {
  const { palette } = useTheme();

  return (
    <>
      <VitalBottomSheet
        visible={showRefs}
        onClose={onCloseRefs}
        title="Scientific Reference Registry"
      >
        {refs.length === 0 ? (
          <EmptyState
            title="No scientific references loaded"
            description="Tap Reload to fetch the clinical reference attributions (WHO, ACSM, ICMR-NIN 2024, ISSN)."
            actionLabel="Reload"
            onAction={onReloadRefs}
            accent="ai"
          />
        ) : (
          refs.map((r) => (
            <VitalSurface key={r.id} elevated style={{ gap: 6 }}>
              <Badge
                tone={r.review_status === "approved" ? "success" : "warning"}
                label={formatReviewStatus(r.review_status)}
              />
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {r.source} ({r.publication_year})
              </Text>
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{r.mapped_rule}</Text>
            </VitalSurface>
          ))
        )}
      </VitalBottomSheet>

      <VitalBottomSheet visible={showPwdSheet} onClose={onClosePwdSheet} title="Change Password">
        {pwdError ? <ErrorBanner message={pwdError} /> : null}
        <VitalInput
          label="Current Password"
          value={curPwd}
          onChangeText={onChangeCurPwd}
          secureTextEntry
        />
        <VitalInput
          label="New Password"
          value={newPwd}
          onChangeText={onChangeNewPwd}
          secureTextEntry
        />
        <VitalButton label="Update Password" loading={updatingPwd} onPress={onUpdatePassword} />
      </VitalBottomSheet>

      <VitalBottomSheet
        visible={showDeleteConfirm}
        onClose={onCloseDeleteConfirm}
        title="Delete Account & Evidence?"
        subtitle="DPDP Act permanent erasure request"
      >
        {deleteError ? <ErrorBanner message={deleteError} /> : null}
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          This will permanently purge your private camera verification evidence and deactivate your
          VITAL account, profile, meals, and workout records. This action cannot be undone.
        </Text>
        <VitalButton
          label="Permanently Delete Account"
          variant="danger"
          loading={deleting}
          onPress={onConfirmDelete}
        />
        <VitalButton
          label="Cancel"
          variant="secondary"
          disabled={deleting}
          onPress={onCloseDeleteConfirm}
        />
      </VitalBottomSheet>
    </>
  );
}
