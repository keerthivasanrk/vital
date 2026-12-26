import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Mic, MicOff, Send, Sparkles } from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface VitaComposerBarProps {
  readonly input: string;
  readonly onChangeInput: (val: string) => void;
  readonly onSendText: () => void;
  readonly busy: boolean;
  readonly activeToolStatus: string | null;
  readonly voiceEnabled: boolean;
  readonly voiceListening: boolean;
  readonly voiceDraft: string;
  readonly onChangeVoiceDraft: (val: string) => void;
  readonly onToggleVoice: () => void;
  readonly onSubmitVoice: () => void;
}

export function VitaComposerBar({
  input,
  onChangeInput,
  onSendText,
  busy,
  activeToolStatus,
  voiceEnabled,
  voiceListening,
  voiceDraft,
  onChangeVoiceDraft,
  onToggleVoice,
  onSubmitVoice,
}: VitaComposerBarProps) {
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const aiInk = palette.mode === "dark" ? "#0A1017" : "#FFFFFF";
  const micDisabled = !voiceEnabled || busy;

  return (
    <View
      style={[
        styles.composerDock,
        {
          backgroundColor: palette.surface,
          borderTopColor: palette.borderSubtle,
          paddingBottom: Math.max(insets.bottom, SPACING.md),
        },
      ]}
    >
      {activeToolStatus ? (
        <View
          testID="vita-tool-status-bar"
          style={[styles.toolBar, { backgroundColor: palette.accentAISoft }]}
        >
          <Sparkles size={14} color={palette.accentAIText} />
          <Text style={[TYPE.caption, { color: palette.accentAIText, fontWeight: "600" }]}>
            {activeToolStatus}
          </Text>
        </View>
      ) : null}

      {!voiceEnabled ? (
        <Text testID="vita-voice-disabled-notice" style={[TYPE.caption, { color: palette.textSecondary }]}>
          {i18n.t("vita.voiceDisabled")}
        </Text>
      ) : null}

      {voiceListening ? (
        <VitalSurface elevated testID="vita-voice-bar" style={styles.voiceBar}>
          <VitalInput
            label="Voice Transcript"
            testID="vita-voice-transcript-input"
            placeholder="Speak or type voice transcript..."
            value={voiceDraft}
            onChangeText={onChangeVoiceDraft}
          />
          <View style={styles.voiceActions}>
            <VitalButton
              compact
              variant="ai"
              testID="vita-voice-submit-btn"
              label="Send Voice"
              disabled={busy || !voiceDraft.trim()}
              onPress={onSubmitVoice}
            />
            <VitalButton
              compact
              variant="ghost"
              testID="vita-voice-cancel-btn"
              label={i18n.t("vita.cancelAction")}
              onPress={onToggleVoice}
            />
          </View>
        </VitalSurface>
      ) : null}

      <View testID="vita-input-dock" style={styles.inputRow}>
        <View style={styles.inputWrap}>
          <VitalInput
            testID="vita-chat-input"
            placeholder="Ask VITA anything..."
            value={input}
            onChangeText={onChangeInput}
          />
        </View>
        <Pressable
          testID="vita-mic-btn"
          onPress={onToggleVoice}
          disabled={micDisabled}
          accessibilityRole="button"
          accessibilityLabel={i18n.t("vita.micLabel")}
          accessibilityState={{ disabled: micDisabled, selected: voiceListening }}
          style={[
            styles.roundBtn,
            {
              backgroundColor: voiceListening ? palette.accentAI : palette.surfaceElevated,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
              opacity: micDisabled ? 0.45 : 1,
            },
          ]}
        >
          {!voiceEnabled || voiceListening ? (
            <MicOff size={18} color={voiceListening ? aiInk : palette.textMuted} />
          ) : (
            <Mic size={18} color={palette.accentAIText} />
          )}
        </Pressable>
        <Pressable
          testID="vita-send-btn"
          onPress={onSendText}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={i18n.t("vita.send")}
          style={[styles.roundBtn, { backgroundColor: palette.accentAI, opacity: busy ? 0.6 : 1 }]}
        >
          <Send size={18} color={aiInk} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  composerDock: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    gap: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  toolBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs + 2,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.pill,
    alignSelf: "flex-start",
  },
  voiceBar: { gap: SPACING.sm },
  voiceActions: { flexDirection: "row", gap: SPACING.sm },
  inputRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  inputWrap: { flex: 1 },
  roundBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});
