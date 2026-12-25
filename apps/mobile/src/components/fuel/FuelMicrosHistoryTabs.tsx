import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Activity } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { SecondaryButton } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { NutrientBar } from "@/src/components/ui/NutrientBar";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { NutritionSummary } from "@/src/lib/api";
import { formatNutrientConfidence, formatNutrientStatus } from "@/src/lib/copy";
import { formatCalories, formatGrams } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { formatLocalDate } from "@/src/lib/timezone";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface FuelMicrosTabProps {
  readonly summary: NutritionSummary | null;
  readonly noNumbersMode?: boolean;
  readonly onOpenEditor: () => void;
  readonly onOpenFullNutrients?: () => void;
}

export function FuelMicrosTab({
  summary,
  noNumbersMode = false,
  onOpenEditor,
  onOpenFullNutrients,
}: FuelMicrosTabProps) {
  const { palette } = useTheme();
  const details = summary?.micronutrients_detail ?? [];

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <View style={styles.rowBetween}>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
          {i18n.t("fuel.nutrients24Title")}
        </Text>
        {onOpenFullNutrients ? (
          <SecondaryButton
            compact
            label="Full View"
            icon={<Activity size={15} color={palette.textPrimary} />}
            onPress={onOpenFullNutrients}
          />
        ) : null}
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        {summary?.single_day_disclaimer ?? i18n.t("fuel.singleDayDisclaimer")}
      </Text>

      {details.length === 0 ? (
        <EmptyState
          title="No micronutrient breakdown yet"
          description="Log a meal today to inspect estimated vitamin and mineral intake against reference values."
          actionLabel="Log a Meal"
          onAction={onOpenEditor}
          accent="cyan"
        />
      ) : (
        details.map((m) => {
          const isMissing = m.available === false || m.status === "not_available";
          if (isMissing || noNumbersMode) {
            const statusText = isMissing
              ? i18n.t("fuel.notAvailableInLogged")
              : formatNutrientStatus(m.status ?? "on_track");
            return (
              <View key={m.key} style={[styles.rowBetween, styles.missingRow, { borderColor: palette.divider }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[TYPE.secondary, { color: palette.textPrimary, fontWeight: "600" }]}>
                    {m.label}
                  </Text>
                  <Text style={[TYPE.caption, { color: palette.textMuted }]}>
                    {isMissing ? i18n.t("fuel.notAvailableInLogged") : m.source}
                  </Text>
                </View>
                <Badge tone={isMissing ? "neutral" : "lime"} label={statusText} />
              </View>
            );
          }

          return (
            <NutrientBar
              key={m.key}
              label={`${m.label} (${m.category === "vitamins" ? "Vitamin" : "Mineral"})`}
              consumed={m.consumed}
              target={m.target}
              unit={m.unit}
              color={m.category === "vitamins" ? palette.accentAI : palette.accentCyan}
              confidence={`${m.source} · ${formatNutrientConfidence(m.confidence)}`}
            />
          );
        })
      )}
    </VitalSurface>
  );
}

interface FuelHistoryTabProps {
  readonly history: readonly {
    readonly date: string;
    readonly calories: number;
    readonly protein_g: number;
  }[];
  readonly noNumbersMode?: boolean;
  readonly onOpenEditor: () => void;
}

export function FuelHistoryTab({
  history,
  noNumbersMode = false,
  onOpenEditor,
}: FuelHistoryTabProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface style={{ gap: SPACING.md }}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>7-Day Intake History</Text>
      {history.length === 0 ? (
        <EmptyState
          title="No meals logged in the past 7 days"
          description="Log your first meal via live camera scan or the Meal Builder to track trends."
          actionLabel="Add a Meal"
          onAction={onOpenEditor}
        />
      ) : (
        history.map((day) => (
          <View key={day.date} style={styles.rowBetween}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {formatLocalDate(day.date)}
            </Text>
            {noNumbersMode ? (
              <Badge tone="lime" label="Nourishment Logged" />
            ) : (
              <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textSecondary }]}>
                {formatCalories(day.calories)} · {formatGrams(day.protein_g)} protein
              </Text>
            )}
          </View>
        ))
      )}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  missingRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
