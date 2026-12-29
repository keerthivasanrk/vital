import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { CoachClientSummaryView } from "@/src/components/coach-hub/CoachClientSummaryView";
import { CoachProgramPushPanel } from "@/src/components/coach-hub/CoachProgramPushPanel";
import { CoachVitaAssistPanel } from "@/src/components/coach-hub/CoachVitaAssistPanel";
import { VitalModal } from "@/src/components/ui/Modal";
import {
  type CoachClientSummaryResponse,
  type CoachHubClientItem,
  type CoachProgramPushResponse,
  vitalClient,
} from "@/src/lib/api";
import { formatEnrollmentStatus } from "@/src/lib/copy";
import { SPACING } from "@/src/theme/tokens";

export interface CoachClientWorkspaceModalProps {
  readonly visible: boolean;
  readonly client: CoachHubClientItem | null;
  readonly onClose: () => void;
  readonly onProgramPushed?: (result: CoachProgramPushResponse) => void;
}

function WorkspaceBody({
  client,
  onProgramPushed,
}: {
  readonly client: CoachHubClientItem;
  readonly onProgramPushed?: (result: CoachProgramPushResponse) => void;
}) {
  const [summary, setSummary] = useState<CoachClientSummaryResponse | null>(null);
  const [loading, setLoading] = useState(
    () => client.consent_granted && client.granted_scopes.length > 0
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [programNote, setProgramNote] = useState("");
  const [isAiAssisted, setIsAiAssisted] = useState(false);

  const hasConsent = client.consent_granted && client.granted_scopes.length > 0;

  const fetchSummary = useCallback(async () => {
    if (!hasConsent) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.getCoachClientSummary(client.enrollment_id);
      setSummary(res);
    } catch (err) {
      setSummary(null);
      setErrorMsg(err instanceof Error ? err.message : "Could not load consented client summary.");
    } finally {
      setLoading(false);
    }
  }, [client.enrollment_id, hasConsent]);

  useEffect(() => {
    if (!hasConsent) return;
    let active = true;
    void vitalClient
      .getCoachClientSummary(client.enrollment_id)
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch((err) => {
        if (active) {
          setSummary(null);
          setErrorMsg(
            err instanceof Error ? err.message : "Could not load consented client summary."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client.enrollment_id, hasConsent]);

  return (
    <View style={styles.content}>
      <CoachClientSummaryView
        client={client}
        summary={summary}
        loading={loading}
        errorMsg={errorMsg}
        onRetry={() => void fetchSummary()}
      />
      {hasConsent ? (
        <>
          <CoachVitaAssistPanel
            enrollmentId={client.enrollment_id}
            onCopyToProgram={(text) => {
              setProgramNote(text);
              setIsAiAssisted(true);
            }}
          />
          <CoachProgramPushPanel
            enrollmentId={client.enrollment_id}
            note={programNote}
            onChangeNote={setProgramNote}
            isAiAssisted={isAiAssisted}
            onChangeAiAssisted={setIsAiAssisted}
            onProgramPushed={onProgramPushed}
          />
        </>
      ) : null}
    </View>
  );
}

export function CoachClientWorkspaceModal({
  visible,
  client,
  onClose,
  onProgramPushed,
}: CoachClientWorkspaceModalProps) {
  return (
    <VitalModal
      testID="coach-client-workspace-modal"
      visible={visible}
      onClose={onClose}
      title={client?.client_display_name ?? "Client Workspace"}
      subtitle={
        client
          ? `${client.offer_title ?? "Coaching Plan"} · ${formatEnrollmentStatus(client.enrollment_status)}`
          : undefined
      }
    >
      {visible && client ? (
        <WorkspaceBody
          key={client.enrollment_id}
          client={client}
          onProgramPushed={onProgramPushed}
        />
      ) : null}
    </VitalModal>
  );
}

const styles = StyleSheet.create({
  content: { gap: SPACING.md },
});
