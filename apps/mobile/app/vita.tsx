import React, { useCallback, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Send } from "lucide-react-native";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalInput } from "@/src/components/ui/VitalInput";
import {
  type VitaChatMessage,
  VitaChatMessages,
} from "@/src/components/vita/VitaChatMessages";
import { VitaIdentityHeader } from "@/src/components/vita/VitaIdentityHeader";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { type CoachPendingAction, vitalClient } from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { SPACING } from "@/src/theme/tokens";

export default function VitaCoachModal() {
  const { displayName } = useAuth();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();

  const [input, setInput] = useState("");
  const [voiceActive, setVoiceActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<VitaChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: `Hey ${displayName.split(" ")[0]}. What are we working on today? I can inspect your Fuel targets, adapt workouts, create battles, and remember your preferences.`,
    },
  ]);
  const [memories, setMemories] = useState<
    { id: string; memory_key: string; memory_value: string }[]
  >([]);

  const loadMemories = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await vitalClient.getCoachMemories();
      setMemories(res.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load VITA memories.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadMemories();
    }, [loadMemories])
  );

  async function sendPrompt(text: string): Promise<void> {
    const clean = text.trim();
    if (!clean || busy) return;
    setInput("");
    setErrorMsg(null);
    setBusy(true);
    setMessages((prev) => [...prev, { id: String(Date.now()), role: "user", text: clean }]);
    try {
      const res = await vitalClient.askCoach(clean);
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-ai`,
          role: "assistant",
          text: res.reply,
          action: res.pending_action,
        },
      ]);
      await loadMemories();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err`,
          role: "assistant",
          text: err instanceof Error ? err.message : "Could not reach VITA right now.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function confirmAction(msgId: string, action: CoachPendingAction): Promise<void> {
    setErrorMsg(null);
    try {
      triggerHaptic("success");
      await vitalClient.executeCoachAction(action.action_type, action.payload);
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, action: null } : m)));
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-done`,
          role: "assistant",
          text: `Done — executed "${action.title}". You can adjust or reverse this anytime in Today or Train.`,
        },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not apply VITA action.");
    }
  }

  async function deleteMemory(memoryId: string): Promise<void> {
    setErrorMsg(null);
    try {
      await vitalClient.deleteCoachMemory(memoryId);
      await loadMemories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove memory.");
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {errorMsg ? <ErrorBanner message={errorMsg} onRetry={loadMemories} /> : null}

        <VitaIdentityHeader
          voiceActive={voiceActive}
          onToggleVoice={() => {
            triggerHaptic("medium");
            setVoiceActive((prev) => !prev);
          }}
          onSelectPrompt={(q) => void sendPrompt(q)}
        />

        <VitaChatMessages
          messages={messages}
          memories={memories}
          onConfirmAction={(msgId, action) => void confirmAction(msgId, action)}
          onDeleteMemory={(memId) => void deleteMemory(memId)}
        />
      </ScrollView>

      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: palette.surface,
            borderTopColor: palette.borderSubtle,
            paddingBottom: Math.max(insets.bottom, SPACING.md),
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <VitalInput
            placeholder={voiceActive ? "Listening... or type here" : "Ask VITA anything..."}
            value={input}
            onChangeText={setInput}
          />
        </View>
        <Pressable
          onPress={() => void sendPrompt(input)}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          style={[
            styles.sendBtn,
            { backgroundColor: palette.accentAI, opacity: busy ? 0.6 : 1 },
          ]}
        >
          <Send size={18} color="#0A1017" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.md, paddingBottom: 24 },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sendBtn: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
