import { useCallback, useRef, useState } from "react";
import type { VitaOrbState } from "@/src/components/ui/VitaOrb";
import { useVitaPreviewActions } from "@/src/components/vita/useVitaPreviewActions";
import { useVitaVoiceAndPrefs } from "@/src/components/vita/useVitaVoiceAndPrefs";
import {
  formatCitationSummary,
  formatToolStatusLabel,
  normalizeVitaLanguage,
  normalizeVitaTone,
  type VitaChatMessage,
} from "@/src/components/vita/vitaTypes";
import { useAuth } from "@/src/context/AuthContext";
import {
  type CoachMemoryItem,
  type CoachMessageV2Response,
  vitalClient,
} from "@/src/lib/api";
import { resolveFeatureFlags } from "@/src/lib/featureFlags";

function buildWelcomeMessage(firstName: string): VitaChatMessage {
  return {
    id: "welcome",
    role: "assistant",
    text: `Hey ${firstName}. What are we working on today? I can inspect your Fuel targets, adapt workouts, create battles, and remember approved preferences.`,
  };
}

function mapResponseToMessage(res: CoachMessageV2Response, id: string): VitaChatMessage {
  return {
    id,
    role: "assistant",
    text: res.reply,
    loading: false,
    citationLabel: formatCitationSummary(res.citations),
    richCards: res.rich_cards,
    citations: res.citations,
    actionPreview: res.action_preview,
    pendingAction: res.pending_action,
    safetyEscalation: res.safety_escalation,
  };
}

export function useVitaChatState() {
  const { displayName } = useAuth();
  const firstName = (displayName || "Athlete").split(" ")[0];
  const [messages, setMessages] = useState<VitaChatMessage[]>(() => [
    buildWelcomeMessage(firstName),
  ]);
  const [memories, setMemories] = useState<CoachMemoryItem[]>([]);
  const [orbState, setOrbState] = useState<VitaOrbState>("idle");
  const [busy, setBusy] = useState(false);
  const [activeToolStatus, setActiveToolStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);

  const refreshMemories = useCallback(async () => {
    const res = await vitalClient.getCoachMemories();
    setMemories(res.items);
  }, []);

  const previewActions = useVitaPreviewActions({
    setMessages,
    setOrbState,
    setErrorMsg,
    refreshMemories,
  });

  const voiceAndPrefs = useVitaVoiceAndPrefs({
    busy,
    setBusy,
    setOrbState,
    setErrorMsg,
    setMessages,
    sessionIdRef,
    refreshMemories,
    mapResponseToMessage,
  });
  const { setAiPersonalizationEnabled, setLanguage, setTone, setVoiceEnabled } = voiceAndPrefs;

  const loadInitial = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [histRes, memRes, consentsRes, flagsRes] = await Promise.all([
        vitalClient.getCoachHistory(),
        vitalClient.getCoachMemories(),
        vitalClient.getConsents().catch(() => []),
        vitalClient.getFeatureFlags().catch(() => null),
      ]);
      setMemories(memRes.items);
      const aiConsent = consentsRes.find((c) => c.consent_type === "ai_personalization");
      setAiPersonalizationEnabled(Boolean(aiConsent?.granted));
      setVoiceEnabled(resolveFeatureFlags(flagsRes?.flags).vita_voice);
      if (histRes.session) {
        sessionIdRef.current = histRes.session.id;
        setTone(normalizeVitaTone(histRes.session.tone));
        setLanguage(normalizeVitaLanguage(histRes.session.locale));
      }
      setMessages(
        histRes.messages.length > 0
          ? histRes.messages.map((item) => ({
              id: item.id,
              role: item.role === "user" ? "user" : "assistant",
              text: item.content,
              richCards: item.rich_cards,
              citations: item.citations,
              citationLabel: formatCitationSummary(item.citations),
            }))
          : [buildWelcomeMessage(firstName)]
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load VITA session.");
    }
  }, [firstName, setAiPersonalizationEnabled, setLanguage, setTone, setVoiceEnabled]);

  const sendPrompt = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean || busy) return;
      setErrorMsg(null);
      setBusy(true);
      setOrbState("thinking");
      setActiveToolStatus("Checking safety & daily context...");
      const stamp = Date.now();
      const aiId = `a-${stamp}-${Math.random().toString(36).slice(2, 6)}`;
      setMessages((prev) => [
        ...prev,
        { id: `u-${stamp}`, role: "user", text: clean },
        { id: aiId, role: "assistant", text: "", loading: true, toolStatus: "Checking context..." },
      ]);
      let doneApplied = false;
      try {
        const finalRes = await vitalClient.streamCoachMessage(
          clean,
          {
            onToolStatus: (trace) => {
              const label = formatToolStatusLabel(trace);
              setActiveToolStatus(label);
              setMessages((prev) => prev.map((m) => (m.id === aiId ? { ...m, toolStatus: label } : m)));
            },
            onToken: (chunk) => {
              setOrbState("speaking");
              setMessages((prev) => prev.map((m) => (m.id === aiId ? { ...m, text: `${m.text}${chunk}` } : m)));
            },
            onCards: (payload) => {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiId
                    ? {
                        ...m,
                        richCards: payload.rich_cards,
                        citations: payload.citations,
                        citationLabel: formatCitationSummary(payload.citations),
                        actionPreview: payload.action_preview,
                        pendingAction: payload.pending_action,
                        safetyEscalation: payload.safety_escalation,
                      }
                    : m
                )
              );
            },
            onDone: (res) => {
              doneApplied = true;
              sessionIdRef.current = res.session_id;
              setAiPersonalizationEnabled(Boolean(res.ai_personalization_enabled));
              setMessages((prev) => prev.map((m) => (m.id === aiId ? mapResponseToMessage(res, aiId) : m)));
            },
          },
          sessionIdRef.current ? { sessionId: sessionIdRef.current } : undefined
        );
        if (!doneApplied && finalRes) {
          sessionIdRef.current = finalRes.session_id;
          setMessages((prev) => prev.map((m) => (m.id === aiId ? mapResponseToMessage(finalRes, aiId) : m)));
        }
        await refreshMemories().catch(() => null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not reach VITA right now.";
        setMessages((prev) =>
          prev.map((m) => (m.id === aiId ? { ...m, loading: false, toolStatus: undefined, error: msg, retryPrompt: clean } : m))
        );
      } finally {
        setBusy(false);
        setActiveToolStatus(null);
        setOrbState("idle");
      }
    },
    [busy, refreshMemories, setAiPersonalizationEnabled]
  );

  return {
    messages,
    memories,
    orbState,
    busy,
    activeToolStatus,
    errorMsg,
    loadInitial,
    sendPrompt,
    ...voiceAndPrefs,
    ...previewActions,
  };
}
