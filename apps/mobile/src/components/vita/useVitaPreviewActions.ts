import { useCallback, useEffect, useRef, useState } from "react";
import { useOptionalToast } from "@/src/components/ui/Toast";
import type { VitaOrbState } from "@/src/components/ui/VitaOrb";
import {
  applyPreviewPatchToCards,
  type VitaChatMessage,
} from "@/src/components/vita/vitaTypes";
import { type CoachActionPreview, vitalClient } from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { i18n } from "@/src/lib/i18n";
import { trackTelemetryEvent } from "@/src/lib/telemetry";

interface PreviewActionsDeps {
  readonly setMessages: React.Dispatch<React.SetStateAction<VitaChatMessage[]>>;
  readonly setOrbState: React.Dispatch<React.SetStateAction<VitaOrbState>>;
  readonly setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  readonly refreshMemories: () => Promise<void>;
}

export function useVitaPreviewActions({
  setMessages,
  setOrbState,
  setErrorMsg,
  refreshMemories,
}: PreviewActionsDeps) {
  const toast = useOptionalToast();
  const [busyPreviewId, setBusyPreviewId] = useState<string | null>(null);
  const busyPreviewRef = useRef<string | null>(null);

  useEffect(() => {
    busyPreviewRef.current = busyPreviewId;
  }, [busyPreviewId]);

  const editPreviewPayload = useCallback(
    (msgId: string, previewId: string, nextPayload: Record<string, unknown>, nextTitle: string) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId || !m.actionPreview || m.actionPreview.id !== previewId) return m;
          const updated: CoachActionPreview = {
            ...m.actionPreview,
            title: nextTitle,
            payload: nextPayload,
          };
          return {
            ...m,
            actionPreview: updated,
            richCards: applyPreviewPatchToCards(m.richCards, updated),
          };
        })
      );
    },
    [setMessages]
  );

  const cancelPreview = useCallback(
    (msgId: string, previewId: string) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.actionPreview?.id === previewId
            ? { ...m, cancelledPreview: true }
            : m
        )
      );
    },
    [setMessages]
  );

  const undoPreview = useCallback(
    async (msgId: string, previewId: string) => {
      if (busyPreviewRef.current) return;
      busyPreviewRef.current = previewId;
      setBusyPreviewId(previewId);
      setOrbState("thinking");
      setErrorMsg(null);
      try {
        const res = await vitalClient.undoCoachPreview(previewId);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  actionPreview: res.preview,
                  richCards: applyPreviewPatchToCards(m.richCards, res.preview),
                }
              : m
          )
        );
        await refreshMemories().catch(() => null);
        triggerHaptic("selection");
        toast?.showToast({ tone: "info", message: i18n.t("vita.undoneToast") });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not undo preview action.");
      } finally {
        busyPreviewRef.current = null;
        setBusyPreviewId(null);
        setOrbState("idle");
      }
    },
    [refreshMemories, setErrorMsg, setMessages, setOrbState, toast]
  );

  const commitPreview = useCallback(
    async (msgId: string, preview: CoachActionPreview) => {
      if (busyPreviewRef.current) return;
      busyPreviewRef.current = preview.id;
      setBusyPreviewId(preview.id);
      setOrbState("thinking");
      setErrorMsg(null);
      try {
        const res = await vitalClient.commitCoachPreview(preview.id, `vita-commit-${preview.id}`);
        trackTelemetryEvent("vita_action_committed", {
          surface: "vita_chat",
          action_type: preview.action_type,
        });
        const merged: CoachActionPreview = {
          ...res.preview,
          title: preview.title,
          payload: preview.payload,
        };
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  actionPreview: merged,
                  richCards: applyPreviewPatchToCards(m.richCards, merged),
                }
              : m
          )
        );
        await refreshMemories().catch(() => null);
        triggerHaptic("success");
        toast?.showToast({
          tone: "success",
          message: `Applied ${merged.title}`,
          actionLabel: "Undo",
          onAction: () => {
            void undoPreview(msgId, res.preview.id);
          },
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not apply VITA action.");
      } finally {
        busyPreviewRef.current = null;
        setBusyPreviewId(null);
        setOrbState("idle");
      }
    },
    [refreshMemories, setErrorMsg, setMessages, setOrbState, toast, undoPreview]
  );

  return {
    busyPreviewId,
    editPreviewPayload,
    cancelPreview,
    commitPreview,
    undoPreview,
  };
}
