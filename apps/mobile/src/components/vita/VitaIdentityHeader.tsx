import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Mic, MicOff, Sparkles } from "lucide-react-native";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { RADII, TYPE } from "@/src/theme/tokens";

const QUICK_PROMPTS = [
  "What should I eat next?",
  "Generate a calisthenics workout",
  "I have no gym today",
  "How much protein remains?",
  "Create a 7-day challenge",
  "Review my progress",
  "I don't want eggs",
] as const;

interface VitaIdentityHeaderProps {
  readonly voiceActive: boolean;
  readonly onToggleVoice: () => void;
  readonly onSelectPrompt: (prompt: string) => void;
}

export function VitaIdentityHeader({
  voiceActive,
  onToggleVoice,
  onSelectPrompt,
}: VitaIdentityHeaderProps) {
  const { palette } = useTheme();

  return (
    <>
      <VitalSurface elevated style={styles.identityCard}>
        <View
          style={[
            styles.orb,
            { backgroundColor: palette.accentAISoft, borderColor: palette.accentAI },
          ]}
        >
          <Sparkles size={22} color={palette.accentAI} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[TYPE.caption, { color: palette.accentAI, fontWeight: "700" }]}>
            VITA · PERSONAL HEALTH INTELLIGENCE
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            {voiceActive
              ? "Listening mode active — speak or type your request below."
              : "Grounded in your real targets. Sensitive actions always ask confirmation."}
          </Text>
        </View>
        <Pressable
          onPress={onToggleVoice}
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

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {QUICK_PROMPTS.map((q) => (
          <Pressable
            key={q}
            onPress={() => onSelectPrompt(q)}
            accessibilityRole="button"
            style={[
              styles.promptPill,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle },
            ]}
          >
            <Text style={[TYPE.caption, { color: palette.textPrimary }]}>{q}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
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
  promptPill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: "center",
  },
});
