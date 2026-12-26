import { useCallback, useState } from "react";
import type { VitaOrbState } from "@/src/components/ui/VitaOrb";
import {
  normalizeVitaLanguage,
  normalizeVitaTone,
  type VitaChatMessage,
} from "@/src/components/vita/vitaTypes";
import {
  type CoachMessageV2Response,
  vitalClient,
  type VitaLanguage,
  type VitaTone,
} from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { i18n } from "@/src/lib/i18n";

interface VoiceAndPrefsDeps {
  readonly busy: boolean;
  readonly setBusy: React.Dispatch<React.SetStateAction<boolean>>;
  readonly setOrbState: React.Dispatch<React.SetStateAction<VitaOrbState>>;
  readonly setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  readonly setMessages: React.Dispatch<React.SetStateAction<VitaChatMessage[]>>;
  readonly sessionIdRef: React.MutableRefObject<string | null>;
  readonly refreshMemories: () => Promise<void>;
  readonly mapResponseToMessage: (res: CoachMessageV2Response, id: string) => VitaChatMessage;
}

export function useVitaVoiceAndPrefs({
  busy,
  setBusy,
  setOrbState,
  setErrorMsg,
  setMessages,
  sessionIdRef,
  refreshMemories,
  mapResponseToMessage,
}: VoiceAndPrefsDeps) {
  const [tone, setTone] = useState<VitaTone>("gentle");
  const [language, setLanguage] = useState<VitaLanguage>("en");
  const [aiPersonalizationEnabled, setAiPersonalizationEnabled] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState("");

  const submitVoiceTranscript = useCallback(
    async (rawTranscript: string) => {
      const clean = rawTranscript.trim();
      if (!clean || busy) return;
      if (!voiceEnabled) {
        setErrorMsg(i18n.t("vita.voiceDisabled"));
        setVoiceListening(false);
        setOrbState("idle");
        return;
      }
      setErrorMsg(null);
      setVoiceListening(false);
      setVoiceDraft("");
      setBusy(true);
      setOrbState("thinking");
      const stamp = Date.now();
      const aiId = `va-${stamp}`;
      setMessages((prev) => [
        ...prev,
        { id: `vu-${stamp}`, role: "user", text: clean },
        { id: aiId, role: "assistant", text: "", loading: true, toolStatus: "Processing voice turn..." },
      ]);
      try {
        const res = await vitalClient.sendCoachVoiceTurn(clean, language, tone);
        sessionIdRef.current = res.session_id;
        setOrbState("speaking");
        setMessages((prev) => prev.map((m) => (m.id === aiId ? mapResponseToMessage(res, aiId) : m)));
        await refreshMemories().catch(() => null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not process voice turn.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiId ? { ...m, loading: false, toolStatus: undefined, error: msg, retryPrompt: clean } : m
          )
        );
      } finally {
        setBusy(false);
        setOrbState("idle");
      }
    },
    [busy, language, mapResponseToMessage, refreshMemories, sessionIdRef, setBusy, setErrorMsg, setMessages, setOrbState, tone, voiceEnabled]
  );

  const updatePreferences = useCallback(
    async (patch: { readonly vita_tone?: VitaTone; readonly vita_language?: VitaLanguage }) => {
      if (patch.vita_tone) setTone(patch.vita_tone);
      if (patch.vita_language) setLanguage(patch.vita_language);
      setErrorMsg(null);
      try {
        const res = await vitalClient.updateCoachPreferences(patch);
        setTone(normalizeVitaTone(res.vita_tone));
        setLanguage(normalizeVitaLanguage(res.vita_language));
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not save VITA preferences.");
      }
    },
    [setErrorMsg]
  );

  const toggleAiPersonalizationConsent = useCallback(
    async (granted: boolean) => {
      setConsentBusy(true);
      setErrorMsg(null);
      try {
        const rec = await vitalClient.updateConsents("ai_personalization", granted);
        setAiPersonalizationEnabled(Boolean(rec.granted));
        triggerHaptic("selection");
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not update AI consent.");
      } finally {
        setConsentBusy(false);
      }
    },
    [setErrorMsg]
  );

  const toggleVoiceListening = useCallback(() => {
    if (!voiceEnabled || busy) return;
    triggerHaptic("medium");
    setVoiceListening((prev) => {
      const next = !prev;
      setOrbState(next ? "listening" : "idle");
      return next;
    });
  }, [busy, setOrbState, voiceEnabled]);

  return {
    tone,
    setTone,
    language,
    setLanguage,
    aiPersonalizationEnabled,
    setAiPersonalizationEnabled,
    consentBusy,
    voiceEnabled,
    setVoiceEnabled,
    voiceListening,
    voiceDraft,
    setVoiceDraft,
    submitVoiceTranscript,
    updatePreferences,
    toggleAiPersonalizationConsent,
    toggleVoiceListening,
  };
}
