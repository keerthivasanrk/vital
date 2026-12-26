import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { BookOpen, CalendarClock, Dumbbell, Swords, TrendingUp, Utensils } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { SecondaryButton } from "@/src/components/ui/Button";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachRichCard } from "@/src/lib/api";
import {
  formatActivityType,
  formatLeaderboardCategory,
  formatPreviewStatus,
  formatReadinessBand,
  formatTrainingStyle,
  formatWorkoutStatus,
} from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface VitaRichCardsProps {
  readonly cards: readonly CoachRichCard[];
  readonly onNavigate: (path: "/fuel" | "/train" | "/battles" | "/scientific-references") => void;
}

function previewTone(status: string): "success" | "neutral" | "ai" {
  return status === "committed" ? "success" : status === "undone" ? "neutral" : "ai";
}

function chartLines(summary: Readonly<Record<string, unknown>>, noNumbers: boolean): string[] {
  const lines: string[] = [];
  if (!noNumbers && typeof summary.sleep_avg_hours === "number") {
    lines.push(`Average sleep: ${summary.sleep_avg_hours.toFixed(1)} h`);
  }
  const readiness = summary.readiness as { band?: unknown; score?: unknown } | undefined;
  if (readiness && typeof readiness === "object") {
    const band = typeof readiness.band === "string" ? formatReadinessBand(readiness.band) : "Ready";
    const score = !noNumbers && typeof readiness.score === "number" ? ` (${readiness.score}/100)` : "";
    lines.push(`Readiness: ${band}${score}`);
  }
  if (!noNumbers && typeof summary.hourly_cap_ml === "number") {
    lines.push(`Hourly sipping cap: <= ${summary.hourly_cap_ml} mL/hr`);
  }
  return lines.length > 0 ? lines : [noNumbers ? "Steady habit summary synced." : "Trend snapshot ready."];
}

function SingleRichCard({
  card,
  index,
  onNavigate,
}: {
  readonly card: CoachRichCard;
  readonly index: number;
  readonly onNavigate: VitaRichCardsProps["onNavigate"];
}) {
  const { palette } = useTheme();

  if (card.card_type === "MealCard") {
    return (
      <VitalSurface testID={`vita-rich-meal-${index}`} style={styles.card}>
        <View style={styles.header}>
          <Utensils size={16} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, styles.title, { color: palette.textPrimary }]}>{card.title}</Text>
        </View>
        {card.suggestions.slice(0, 3).map((s, idx) => (
          <View key={`${s.title}-${idx}`} style={styles.itemRow}>
            <Text style={[TYPE.secondary, { color: palette.textPrimary, flex: 1 }]}>• {s.title}</Text>
            {!card.no_numbers_mode && typeof s.calories === "number" ? (
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
                {formatCalories(s.calories)}
                {typeof s.protein_g === "number" ? ` · ${formatGrams(s.protein_g)} P` : ""}
              </Text>
            ) : null}
          </View>
        ))}
        {card.parsed_items.slice(0, 3).map((it, idx) => (
          <Text key={`parsed-${idx}`} style={[TYPE.caption, { color: palette.textSecondary }]}>
            • {String(it.canonical_name ?? it.display_name ?? it.name ?? "Meal item")}
          </Text>
        ))}
        <SecondaryButton compact testID="vita-open-meal-builder-btn" label="Open Meal Builder" onPress={() => onNavigate("/fuel")} />
      </VitalSurface>
    );
  }

  if (card.card_type === "WorkoutCard") {
    const styleLabel = card.training_style ? formatTrainingStyle(card.training_style) : null;
    const woStatusLabel = card.status ? formatWorkoutStatus(card.status) : null;
    return (
      <VitalSurface testID={`vita-rich-workout-${index}`} style={styles.card}>
        <View style={styles.header}>
          <Dumbbell size={16} color={palette.accentAI} />
          <Text style={[TYPE.bodyStrong, styles.title, { color: palette.textPrimary }]}>{card.title}</Text>
        </View>
        <View style={styles.badgeRow}>
          {styleLabel ? <Badge tone="ai" label={styleLabel} /> : null}
          {woStatusLabel ? <Badge tone="neutral" label={woStatusLabel} /> : null}
          {card.suggest_deload ? <Badge tone="warning" label="Deload Suggested" /> : null}
        </View>
        {card.progression_recommendations.slice(0, 3).map((rec, idx) => (
          <Text key={`prog-${idx}`} style={[TYPE.caption, { color: palette.textSecondary }]}>
            • {String(rec.exercise_name ?? rec.title ?? `Exercise ${idx + 1}`)}
            {typeof rec.cue === "string" ? ` — ${rec.cue}` : ""}
          </Text>
        ))}
        <SecondaryButton compact testID="vita-open-train-btn" label="Open Train" onPress={() => onNavigate("/train")} />
      </VitalSurface>
    );
  }

  if (card.card_type === "ChartCard") {
    return (
      <VitalSurface testID={`vita-rich-chart-${index}`} style={styles.card}>
        <View style={styles.header}>
          <TrendingUp size={16} color={palette.accentCyan} />
          <Text style={[TYPE.bodyStrong, styles.title, { color: palette.textPrimary }]}>{card.title}</Text>
        </View>
        {chartLines(card.summary, card.no_numbers_mode).map((line) => (
          <Text key={line} style={[TYPE.caption, { color: palette.textSecondary }]}>• {line}</Text>
        ))}
      </VitalSurface>
    );
  }

  if (card.card_type === "PlanDiffCard") {
    const pvStatusLabel = formatPreviewStatus(card.status);
    return (
      <VitalSurface testID={`vita-rich-plandiff-${index}`} style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.bodyStrong, styles.title, { color: palette.textPrimary }]}>{card.title}</Text>
          <Badge tone={previewTone(card.status)} label={pvStatusLabel} />
        </View>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{card.summary}</Text>
      </VitalSurface>
    );
  }

  if (card.card_type === "ReminderCard") {
    const pvStatusLabel = formatPreviewStatus(card.status);
    const catLabel = card.category ? formatActivityType(card.category) : null;
    return (
      <VitalSurface testID={`vita-rich-reminder-${index}`} style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={[styles.header, { flex: 1 }]}>
            <CalendarClock size={16} color={palette.accentCyan} />
            <Text style={[TYPE.bodyStrong, styles.title, { color: palette.textPrimary }]}>{card.title}</Text>
          </View>
          <Badge tone={previewTone(card.status)} label={pvStatusLabel} />
        </View>
        <View style={styles.badgeRow}>
          {card.scheduled_time ? <Badge tone="cyan" label={card.scheduled_time} /> : null}
          {catLabel ? <Badge tone="neutral" label={catLabel} /> : null}
        </View>
      </VitalSurface>
    );
  }

  if (card.card_type === "BattleCard") {
    const pvStatusLabel = formatPreviewStatus(card.status);
    const catLabel = card.category ? formatLeaderboardCategory(card.category) : null;
    return (
      <VitalSurface testID={`vita-rich-battle-${index}`} style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={[styles.header, { flex: 1 }]}>
            <Swords size={16} color={palette.accentLimeText} />
            <Text style={[TYPE.bodyStrong, styles.title, { color: palette.textPrimary }]}>{card.title}</Text>
          </View>
          <Badge tone={previewTone(card.status)} label={pvStatusLabel} />
        </View>
        <View style={styles.badgeRow}>
          {catLabel ? <Badge tone="lime" label={catLabel} /> : null}
          <Badge tone="neutral" label={`${card.duration_days} days`} />
        </View>
        <SecondaryButton compact testID="vita-open-battles-btn" label="Open Battles" onPress={() => onNavigate("/battles")} />
      </VitalSurface>
    );
  }

  if (card.card_type === "SourceCard") {
    return (
      <VitalSurface testID={`vita-rich-source-${index}`} style={styles.card}>
        <View style={styles.header}>
          <BookOpen size={16} color={palette.accentAIText} />
          <Text style={[TYPE.bodyStrong, styles.title, { color: palette.textPrimary }]}>{card.title}</Text>
        </View>
        {card.citations.map((cit, citIdx) => (
          <View key={`${cit.source_id}-${citIdx}`} style={styles.citRow}>
            <Text style={[TYPE.secondary, { color: palette.textPrimary, fontWeight: "600" }]}>{cit.title}</Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              {cit.section} · {cit.year}{cit.licence ? ` · ${cit.licence}` : ""}
            </Text>
          </View>
        ))}
        <SecondaryButton compact testID="vita-open-references-btn" label="Open References" onPress={() => onNavigate("/scientific-references")} />
      </VitalSurface>
    );
  }

  return null;
}

export function VitaRichCards({ cards, onNavigate }: VitaRichCardsProps) {
  const nonSafety = cards.filter((c) => c.card_type !== "SafetyCard");
  if (nonSafety.length === 0) return null;
  return (
    <View style={styles.list}>
      {nonSafety.map((card, index) => (
        <SingleRichCard key={`${card.card_type}-${index}`} card={card} index={index} onNavigate={onNavigate} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  card: { borderRadius: RADII.md, gap: SPACING.xs + 2 },
  header: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  title: { flex: 1 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs + 2 },
  itemRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  citRow: { gap: 2 },
});
