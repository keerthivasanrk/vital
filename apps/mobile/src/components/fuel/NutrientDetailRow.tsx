import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Badge, type BadgeTone } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { NutrientBar } from "@/src/components/ui/NutrientBar";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { MicronutrientDetail } from "@/src/lib/api";
import { formatNutrientStatus } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface NutrientDetailRowProps {
  readonly item: MicronutrientDetail;
  readonly noNumbersMode: boolean;
}

function statusBadgeTone(status: string): BadgeTone {
  switch (status) {
    case "above_ul":
      return "warning";
    case "high":
      return "info";
    case "low":
      return "cyan";
    case "on_track":
      return "lime";
    default:
      return "neutral";
  }
}

function formatMetric(value: number): string {
  const decimals = Number.isInteger(value) ? 0 : 1;
  return formatNumber(value, { decimals });
}

export function NutrientDetailRow({ item, noNumbersMode }: NutrientDetailRowProps) {
  const { palette } = useTheme();
  const isMissing = item.available === false || item.status === "not_available";
  const coverage = item.measured_coverage_pct ?? (isMissing ? 0 : 100);
  const consumed = item.intake ?? item.consumed ?? 0;
  const target = item.target ?? 0;
  const pct =
    item.pct_of_target ??
    (target > 0 ? Math.round((consumed / target) * 1000) / 10 : 0);
  const contributors = item.top_contributors ?? [];

  if (isMissing) {
    return (
      <VitalSurface>
        <View testID={`nutrient-row-${item.key}`} style={{ gap: SPACING.xs + 2 }}>
          <View style={styles.rowBetween}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
              {item.label}
            </Text>
            <Badge
              testID={`nutrient-na-badge-${item.key}`}
              tone="neutral"
              label={i18n.t("fuel.notAvailableInLogged")}
            />
          </View>
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
            Coverage: {formatMetric(coverage)}% · {item.source}
          </Text>
          {item.explanation ? (
            <Text style={[TYPE.caption, { color: palette.textMuted }]}>{item.explanation}</Text>
          ) : null}
        </View>
      </VitalSurface>
    );
  }

  const barColor =
    item.status === "above_ul"
      ? palette.warning
      : item.category === "vitamins"
        ? palette.accentAI
        : item.category === "minerals"
          ? palette.accentCyan
          : palette.accentLime;

  return (
    <VitalSurface>
      <View testID={`nutrient-row-${item.key}`} style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
            {item.label}
          </Text>
          <Badge
            tone={statusBadgeTone(item.status ?? "on_track")}
            label={formatNutrientStatus(item.status ?? "on_track")}
          />
        </View>

        {!noNumbersMode ? (
          <>
            <NutrientBar
              label={item.label}
              consumed={consumed}
              target={target}
              unit={item.unit}
              color={barColor}
            />
            <View style={styles.rowBetween}>
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textPrimary }]}>
                {formatMetric(consumed)} / {formatMetric(target)} {item.unit} ({formatMetric(pct)}%)
              </Text>
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textMuted }]}>
                {formatMetric(coverage)}% coverage · {item.source}
              </Text>
            </View>
          </>
        ) : (
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
            {formatMetric(coverage)}% coverage · {item.source}
          </Text>
        )}

        {item.tul_warning ? (
          <Banner
            testID={`nutrient-tul-${item.key}`}
            tone="warning"
            title={i18n.t("fuel.tulCaution")}
            message={
              item.tul_limit !== null && item.tul_limit !== undefined && !noNumbersMode
                ? `${item.tul_warning} (Upper limit: ${formatMetric(item.tul_limit)} ${item.unit})`
                : item.tul_warning
            }
          />
        ) : null}

        {contributors.length > 0 ? (
          <View style={[styles.contribBox, { backgroundColor: palette.surfaceElevated }]}>
            <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
              {i18n.t("fuel.topContributors")}
            </Text>
            {contributors.map((c, idx) => (
              <View key={`${c.display_name}-${idx}`} style={styles.rowBetween}>
                <Text style={[TYPE.caption, { color: palette.textPrimary, flex: 1 }]}>
                  {c.display_name}
                </Text>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                  {noNumbersMode
                    ? `${formatMetric(c.share_pct)}% share`
                    : `${formatMetric(c.amount)} ${c.unit} (${formatMetric(c.share_pct)}%)`}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.xs + 2,
  },
  contribBox: {
    borderRadius: RADII.sm,
    padding: SPACING.sm + 2,
    gap: SPACING.xs,
  },
});
