import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface NutrientSummaryCardProps {
  readonly coveragePct: number;
  readonly unmeasuredCount: number;
  readonly hasTulWarnings: boolean;
  readonly tulWarnings: readonly string[];
  readonly summaryNotice?: string;
  readonly singleDayDisclaimer: string;
  readonly noNumbersMode: boolean;
}

function formatPct(pct: number): string {
  const decimals = Number.isInteger(pct) ? 0 : 1;
  return formatNumber(pct, { decimals });
}

export function NutrientSummaryCard({
  coveragePct,
  unmeasuredCount,
  hasTulWarnings,
  tulWarnings,
  summaryNotice,
  singleDayDisclaimer,
  noNumbersMode,
}: NutrientSummaryCardProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.wrap}>
      <VitalSurface elevated style={{ gap: SPACING.sm }}>
        <View style={styles.headerRow}>
          <Text style={[TYPE.h2, { color: palette.textPrimary, flex: 1 }]}>
            {i18n.t("fuel.nutrients24Title")}
          </Text>
          {noNumbersMode ? <Badge tone="ai" label="No-Numbers" /> : null}
        </View>

        <View style={styles.statsRow}>
          <Badge
            testID="nutrients-coverage-badge"
            tone="cyan"
            label={i18n.t("fuel.coverageLabel", { pct: formatPct(coveragePct) })}
          />
          <Badge
            testID="nutrients-unmeasured-badge"
            tone="neutral"
            label={i18n.t("fuel.unmeasuredCount", {
              count: formatNumber(unmeasuredCount),
            })}
          />
        </View>

        {summaryNotice ? (
          <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textSecondary }]}>
            {summaryNotice}
          </Text>
        ) : null}

        {noNumbersMode ? (
          <Text style={[TYPE.caption, { color: palette.accentAIText }]}>
            No-Numbers Mode active: showing food coverage, availability status, and qualitative
            guidance without numeric intake targets.
          </Text>
        ) : null}
      </VitalSurface>

      {hasTulWarnings && tulWarnings.length > 0 ? (
        <Banner
          testID="nutrients-tul-banner"
          tone="warning"
          title={i18n.t("fuel.tulCaution")}
          message={tulWarnings.join("\n")}
        />
      ) : null}

      <Banner
        testID="nutrients-single-day-notice"
        tone="info"
        message={singleDayDisclaimer}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.md },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  statsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.sm,
  },
});
