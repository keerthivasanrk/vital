import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Brain, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Chip } from "@/src/components/ui/Chip";
import { VitaOrb, type VitaOrbState } from "@/src/components/ui/VitaOrb";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import {
  QUICK_PROMPT_KEYS,
  VITA_LANGUAGE_OPTIONS,
  VITA_TONE_OPTIONS,
} from "@/src/components/vita/vitaTypes";
import { useTheme } from "@/src/context/ThemeContext";
import type { VitaLanguage, VitaTone } from "@/src/lib/api";
import { formatVitaLanguage, formatVitaTone } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface VitaIdentityHeaderProps {
  readonly orbState: VitaOrbState;
  readonly memoriesCount: number;
  readonly tone: VitaTone;
  readonly language: VitaLanguage;
  readonly aiPersonalizationEnabled: boolean;
  readonly consentBusy?: boolean;
  readonly onSelectTone: (tone: VitaTone) => void;
  readonly onSelectLanguage: (language: VitaLanguage) => void;
  readonly onSelectPrompt: (prompt: string) => void;
  readonly onToggleAiPersonalization: (granted: boolean) => void;
  readonly onOpenMemoryManager: () => void;
}

const ORB_SUBTITLES: Readonly<Record<VitaOrbState, string>> = {
  idle: "Grounded in your real targets. Sensitive actions always ask confirmation.",
  listening: "Listening mode active — enter your transcript below.",
  thinking: "Checking deterministic tools & guidelines...",
  speaking: "Sharing grounded guidance...",
};

export function VitaIdentityHeader({
  orbState,
  memoriesCount,
  tone,
  language,
  aiPersonalizationEnabled,
  consentBusy = false,
  onSelectTone,
  onSelectLanguage,
  onSelectPrompt,
  onToggleAiPersonalization,
  onOpenMemoryManager,
}: VitaIdentityHeaderProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.container}>
      <VitalSurface elevated style={styles.identityCard}>
        <VitaOrb state={orbState} size={48} testID="vita-header-orb" />
        <View style={styles.identityText}>
          <Text style={[TYPE.caption, { color: palette.accentAIText, fontWeight: "700" }]}>
            VITA · PERSONAL HEALTH INTELLIGENCE
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            {ORB_SUBTITLES[orbState]}
          </Text>
        </View>
        <Pressable
          onPress={onOpenMemoryManager}
          testID="vita-memory-btn"
          accessibilityRole="button"
          accessibilityLabel={`Memory Manager (${memoriesCount})`}
          style={[styles.memoryBtn, { backgroundColor: palette.surface, borderColor: palette.borderSubtle }]}
        >
          <Brain size={16} color={palette.accentAIText} />
          <Text style={[TYPE.caption, { color: palette.textPrimary, fontWeight: "700" }]}>
            {memoriesCount}
          </Text>
        </Pressable>
      </VitalSurface>

      {!aiPersonalizationEnabled ? (
        <VitalSurface testID="vita-ai-consent-card" style={styles.consentCard}>
          <View style={styles.consentHeader}>
            <ShieldCheck size={16} color={palette.accentAIText} />
            <Text style={[TYPE.caption, { color: palette.textSecondary, flex: 1 }]}>
              {i18n.t("vita.aiPersonalizationNotice")}
            </Text>
          </View>
          <VitalButton
            compact
            variant="ai"
            loading={consentBusy}
            testID="vita-enable-ai-consent-btn"
            label={i18n.t("vita.enableAiPersonalization")}
            onPress={() => onToggleAiPersonalization(true)}
          />
        </VitalSurface>
      ) : (
        <View style={styles.consentActiveRow}>
          <Badge tone="ai" label="Cloud AI Personalization On" />
          <Pressable
            onPress={() => onToggleAiPersonalization(false)}
            disabled={consentBusy}
            testID="vita-disable-ai-consent-btn"
            accessibilityRole="button"
            accessibilityLabel="Turn off Cloud AI Personalization"
            style={styles.revokeBtn}
          >
            <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "600" }]}>
              Turn off
            </Text>
          </Pressable>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {VITA_TONE_OPTIONS.map((t) => (
          <Chip
            key={t}
            domain="vita"
            testID={`vita-tone-${t}`}
            label={i18n.t(`vita.tones.${t}`) || formatVitaTone(t)}
            selected={tone === t}
            onPress={() => onSelectTone(t)}
          />
        ))}
        {VITA_LANGUAGE_OPTIONS.map((lang) => (
          <Chip
            key={lang}
            domain="flow"
            testID={`vita-lang-${lang}`}
            label={formatVitaLanguage(lang)}
            selected={language === lang}
            onPress={() => onSelectLanguage(lang)}
          />
        ))}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {QUICK_PROMPT_KEYS.map((key) => {
          const promptText = i18n.t(`vita.quickPrompts.${key}`);
          return (
            <Pressable
              key={key}
              testID={`vita-quick-prompt-${key}`}
              onPress={() => onSelectPrompt(promptText)}
              accessibilityRole="button"
              style={[styles.promptPill, { backgroundColor: palette.surfaceElevated, borderColor: palette.borderSubtle }]}
            >
              <Text style={[TYPE.caption, { color: palette.textPrimary }]}>{promptText}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.sm },
  identityCard: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  identityText: { flex: 1, gap: 2 },
  memoryBtn: {
    minWidth: 48,
    minHeight: 44,
    paddingHorizontal: SPACING.sm + 2,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  consentCard: { gap: SPACING.sm },
  consentHeader: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.xs + 2 },
  consentActiveRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  revokeBtn: { minWidth: 44, minHeight: 44, justifyContent: "center", paddingHorizontal: SPACING.sm },
  chipRow: { gap: SPACING.xs + 2, paddingVertical: 2 },
  promptPill: {
    minHeight: 44,
    paddingHorizontal: SPACING.md + 2,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: "center",
  },
});
