import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Sparkles } from "lucide-react-native";
import { Banner } from "@/src/components/ui/Banner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useLocale } from "@/src/context/LocaleContext";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { triggerHaptic } from "@/src/lib/haptics";
import { getAuraDomainTokens, RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

const SCORE_SCALE = [1, 2, 3, 4, 5] as const;

type PulseFeedback =
  | { readonly tone: "info"; readonly message: string }
  | null;

interface ScoreRowProps {
  readonly label: string;
  readonly value: number | null;
  readonly prefix: string;
  readonly accentColor: string;
  readonly softColor: string;
  readonly onSelect: (score: number) => void;
}

function ScoreChipRow({
  label,
  value,
  prefix,
  accentColor,
  softColor,
  onSelect,
}: ScoreRowProps) {
  const { palette } = useTheme();
  const { t } = useLocale();

  return (
    <View style={styles.questionBlock}>
      <Text style={[TYPE.callout, { color: palette.textPrimary }]}>{label}</Text>
      <View style={styles.chipRow} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {SCORE_SCALE.map((score) => {
          const active = value === score;
          return (
            <Pressable
              key={score}
              testID={`wellbeing-${prefix}-${score}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: active, selected: active }}
              accessibilityLabel={`${label} ${score}`}
              onPress={() => {
                triggerHaptic("selection");
                onSelect(score);
              }}
              style={[
                styles.scoreChip,
                {
                  backgroundColor: active ? softColor : palette.surfaceElevated,
                  borderColor: active ? accentColor : palette.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  TYPE.bodyStrong,
                  TABULAR_NUMS,
                  { color: active ? accentColor : palette.textPrimary },
                ]}
              >
                {score}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {value !== null ? (
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          {t("rest.wellbeingScoreHint", { score: value })}
        </Text>
      ) : null}
    </View>
  );
}

export function WellbeingPulseCard() {
  const { palette } = useTheme();
  const { locale, t } = useLocale();
  const restTokens = getAuraDomainTokens(palette.mode, "rest");

  const [energyScore, setEnergyScore] = useState<number | null>(null);
  const [calmnessScore, setCalmnessScore] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<PulseFeedback>(null);

  async function handleSubmit(): Promise<void> {
    if (submitting || energyScore === null || calmnessScore === null) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const localDate = new Date().toISOString().slice(0, 10);
      const res = await vitalClient.submitWellbeingPulse({
        energy_score: energyScore,
        calmness_score: calmnessScore,
        locale,
        local_date: localDate,
      });
      triggerHaptic("success");
      if (res.accepted) {
        setFeedback({ tone: "info", message: t("rest.wellbeingSaved") });
      } else if (res.reason === "consent_not_granted") {
        setFeedback({ tone: "info", message: t("rest.wellbeingConsentNotice") });
      } else {
        setFeedback({ tone: "info", message: t("rest.wellbeingSavedLocal") });
      }
    } catch {
      triggerHaptic("warning");
      setFeedback({ tone: "info", message: t("rest.wellbeingOfflineError") });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <VitalSurface testID="wellbeing-pulse-card" style={styles.card}>
      <View style={styles.headerRow}>
        <Sparkles size={18} color={restTokens.accent} />
        <Text style={[TYPE.h3, styles.headerTitle, { color: palette.textPrimary }]}>
          {t("rest.wellbeingPulseTitle")}
        </Text>
      </View>

      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
        {t("rest.wellbeingPulseSubtitle")}
      </Text>

      <ScoreChipRow
        label={t("rest.wellbeingEnergyLabel")}
        value={energyScore}
        prefix="energy"
        accentColor={restTokens.accent}
        softColor={restTokens.soft}
        onSelect={setEnergyScore}
      />

      <ScoreChipRow
        label={t("rest.wellbeingCalmnessLabel")}
        value={calmnessScore}
        prefix="calmness"
        accentColor={palette.accentCyan}
        softColor={palette.accentCyanSoft}
        onSelect={setCalmnessScore}
      />

      {feedback ? (
        <Banner
          testID="wellbeing-pulse-feedback"
          tone={feedback.tone}
          message={feedback.message}
        />
      ) : null}

      <VitalButton
        testID="wellbeing-pulse-submit-btn"
        label={t("rest.wellbeingSubmit")}
        variant="secondary"
        disabled={energyScore === null || calmnessScore === null || submitting}
        loading={submitting}
        onPress={() => void handleSubmit()}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.xs + 2 },
  headerTitle: { flexShrink: 1 },
  questionBlock: { gap: SPACING.xs + 2 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  scoreChip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
