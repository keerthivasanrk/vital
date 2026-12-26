import React, { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { useVitaChatState } from "@/src/components/vita/useVitaChatState";
import { VitaChatMessages } from "@/src/components/vita/VitaChatMessages";
import { VitaComposerBar } from "@/src/components/vita/VitaComposerBar";
import { VitaIdentityHeader } from "@/src/components/vita/VitaIdentityHeader";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING } from "@/src/theme/tokens";

export default function VitaScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const state = useVitaChatState();
  const { loadInitial } = state;
  const [input, setInput] = useState("");

  useFocusEffect(
    useCallback(() => {
      void loadInitial();
    }, [loadInitial])
  );

  function handleSendText(): void {
    const clean = input.trim();
    if (!clean || state.busy) return;
    setInput("");
    void state.sendPrompt(clean);
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}
    >
      <ScrollView
        testID="vita-chat-scroll"
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {state.errorMsg ? (
          <ErrorBanner message={state.errorMsg} onRetry={() => void loadInitial()} />
        ) : null}

        <VitaIdentityHeader
          orbState={state.orbState}
          memoriesCount={state.memories.length}
          tone={state.tone}
          language={state.language}
          aiPersonalizationEnabled={state.aiPersonalizationEnabled}
          consentBusy={state.consentBusy}
          onSelectTone={(tone) => void state.updatePreferences({ vita_tone: tone })}
          onSelectLanguage={(lang) => void state.updatePreferences({ vita_language: lang })}
          onSelectPrompt={(prompt) => void state.sendPrompt(prompt)}
          onToggleAiPersonalization={(granted) => void state.toggleAiPersonalizationConsent(granted)}
          onOpenMemoryManager={() => router.push("/vita/memory")}
        />

        <VitaChatMessages
          messages={state.messages}
          memories={state.memories}
          busyPreviewId={state.busyPreviewId}
          onConfirmPreview={(msgId, pv) => void state.commitPreview(msgId, pv)}
          onEditPreview={state.editPreviewPayload}
          onCancelPreview={state.cancelPreview}
          onUndoPreview={(msgId, pvId) => void state.undoPreview(msgId, pvId)}
          onRetryPrompt={(prompt) => void state.sendPrompt(prompt)}
          onNavigate={(path) => router.push(path)}
          onOpenMemoryManager={() => router.push("/vita/memory")}
        />
      </ScrollView>

      <VitaComposerBar
        input={input}
        onChangeInput={setInput}
        onSendText={handleSendText}
        busy={state.busy}
        activeToolStatus={state.activeToolStatus}
        voiceEnabled={state.voiceEnabled}
        voiceListening={state.voiceListening}
        voiceDraft={state.voiceDraft}
        onChangeVoiceDraft={state.setVoiceDraft}
        onToggleVoice={state.toggleVoiceListening}
        onSubmitVoice={() => void state.submitVoiceTranscript(state.voiceDraft)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.md, paddingBottom: 24 },
});
