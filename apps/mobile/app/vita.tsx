import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Check, Mic, MicOff, Send, Sparkles, Trash2 } from "lucide-react-native";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { CoachPendingAction, vitalClient } from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const QUICK_PROMPTS = [
  "What should I eat next?",
  "Generate a calisthenics workout",
  "I have no gym today",
  "How much protein remains?",
  "Create a 7-day challenge",
  "Review my progress",
  "I don't want eggs",
];

export default function VitaCoachModal() {
  const { displayName } = useAuth();
  const { palette } = useTheme();

  const [input, setInput] = useState("");
  const [voiceActive, setVoiceActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<
    Array<{ id: string; role: "user" | "assistant"; text: string; action?: CoachPendingAction | null }>
  >([
    {
      id: "welcome",
      role: "assistant",
      text: `Hey ${displayName.split(" ")[0]}. What are we working on today? I can inspect your Fuel targets, adapt workouts, create battles, and remember your preferences.`,
    },
  ]);
  const [memories, setMemories] = useState<Array<{ id: string; memory_key: string; memory_value: string }>>([]);

  const loadMemories = useCallback(async () => {
    const res = await vitalClient.getCoachMemories();
    setMemories(res.items);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadMemories();
    }, [loadMemories])
  );

  async function sendPrompt(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setInput("");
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

  async function confirmAction(msgId: string, action: CoachPendingAction) {
    triggerHaptic("success");
    await vitalClient.executeCoachAction(action.action_type, action.payload);
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, action: null } : m))
    );
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-done`,
        role: "assistant",
        text: `Done — executed "${action.title}". You can adjust or reverse this anytime in Today or Train.`,
      },
    ]);
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* AI Identity & Listening Banner */}
        <VitalSurface elevated style={styles.identityCard}>
          <View style={[styles.orb, { backgroundColor: palette.accentAISoft, borderColor: palette.accentAI }]}>
            <Sparkles size={22} color={palette.accentAI} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[TYPE.caption, { color: palette.accentAI }]}>
              VITA · PERSONAL HEALTH INTELLIGENCE
            </Text>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              {voiceActive
                ? "Listening mode active — speak or type your request below."
                : "Grounded in your real targets. Sensitive actions always ask confirmation."}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              triggerHaptic("medium");
              setVoiceActive(!voiceActive);
            }}
            accessibilityRole="button"
            accessibilityLabel="Toggle voice listening"
            style={[
              styles.micBtn,
              { backgroundColor: voiceActive ? palette.accentAI : palette.surface },
            ]}
          >
            {voiceActive ? (
              <MicOff size={18} color="#0A1017" />
            ) : (
              <Mic size={18} color={palette.accentAI} />
            )}
          </Pressable>
        </VitalSurface>

        {/* Quick Prompts */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {QUICK_PROMPTS.map((q) => (
            <Pressable
              key={q}
              onPress={() => sendPrompt(q)}
              style={[styles.promptPill, { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle }]}
            >
              <Text style={[TYPE.caption, { color: palette.textPrimary }]}>{q}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Conversation */}
        {messages.map((m) => (
          <View
            key={m.id}
            style={[
              styles.bubble,
              {
                alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                backgroundColor: m.role === "user" ? palette.accentAI : palette.surface,
                borderColor: palette.borderSubtle,
              },
            ]}
          >
            <Text
              style={[
                TYPE.body,
                { color: m.role === "user" ? "#0A1017" : palette.textPrimary },
              ]}
            >
              {m.text}
            </Text>

            {m.action ? (
              <View style={[styles.actionBox, { backgroundColor: palette.surfaceElevated }]}>
                <Text style={[TYPE.caption, { color: palette.accentAI }]}>ACTION PREVIEW</Text>
                <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{m.action.title}</Text>
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{m.action.summary}</Text>
                <VitalButton
                  label="Confirm & Apply"
                  variant="ai"
                  compact
                  icon={<Check size={15} color="#0A1017" />}
                  onPress={() => confirmAction(m.id, m.action!)}
                />
              </View>
            ) : null}
          </View>
        ))}

        {/* User-Approved Memories */}
        {memories.length > 0 && (
          <VitalSurface style={{ gap: 8 }}>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>APPROVED VITA MEMORY</Text>
            {memories.map((mem) => (
              <View key={mem.id} style={styles.memRow}>
                <Text style={[TYPE.secondary, { color: palette.textPrimary, flex: 1 }]}>
                  • {mem.memory_value}
                </Text>
                <Pressable
                  onPress={async () => {
                    await vitalClient.deleteCoachMemory(mem.id);
                    await loadMemories();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete memory ${mem.memory_key}`}
                  style={styles.deleteMemBtn}
                >
                  <Trash2 size={15} color={palette.textMuted} />
                </Pressable>
              </View>
            ))}
          </VitalSurface>
        )}
      </ScrollView>

      {/* Bottom Input */}
      <View style={[styles.inputBar, { backgroundColor: palette.surface, borderTopColor: palette.borderSubtle }]}>
        <View style={{ flex: 1 }}>
          <VitalInput
            placeholder={voiceActive ? "Listening... or type here" : "Ask VITA anything..."}
            value={input}
            onChangeText={setInput}
          />
        </View>
        <Pressable
          onPress={() => sendPrompt(input)}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          style={[styles.sendBtn, { backgroundColor: palette.accentAI }]}
        >
          <Send size={18} color="#0A1017" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: SPACING.xl, gap: SPACING.md, paddingBottom: 24 },
  identityCard: { flexDirection: "row", alignItems: "center", gap: 12 },
  orb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  micBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  deleteMemBtn: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  promptPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADII.pill, borderWidth: 1 },
  bubble: {
    maxWidth: "88%",
    padding: 14,
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  actionBox: { padding: 12, borderRadius: RADII.md, gap: 6 },
  memRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sendBtn: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
