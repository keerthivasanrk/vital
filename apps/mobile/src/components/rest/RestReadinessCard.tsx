import React from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { HeartPulse } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { ProgressRing } from "@/src/components/ui/ProgressRing";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { ReadinessCheckinItem } from "@/src/lib/api";
import { formatReadinessBand } from "@/src/lib/copy";
import { i18n } from "@/src/lib/i18n";
import { getAuraDomainTokens, RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface RestReadinessCardProps {
  readonly readiness: ReadinessCheckinItem | null;
  readonly onOpenCheckin: () => void;
}

interface WeightBarItem {
  readonly key: string;
  readonly label: string;
  readonly weight: number;
}

function resolveWeightRows(weights?: Readonly<Record<string, number>>): readonly WeightBarItem[] {
  const source = weights && Object.keys(weights).length > 0 ? weights : { sleep: 0.45, soreness: 0.25, stress: 0.3 };
  const rows: WeightBarItem[] = [
    { key: "sleep", label: "Sleep", weight: source.sleep ?? 0.45 },
    { key: "soreness", label: "Soreness", weight: source.soreness ?? 0.25 },
    { key: "stress", label: "Stress", weight: source.stress ?? 0.3 },
  ];
  if (typeof source.resting_hr_delta === "number" && source.resting_hr_delta > 0) {
    rows.push({ key: "resting_hr_delta", label: "+HR", weight: source.resting_hr_delta });
  }
  return rows;
}

export function RestReadinessCard({ readiness, onOpenCheckin }: RestReadinessCardProps) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stackHero = fontScale >= 1.5;
  const restTokens = getAuraDomainTokens(palette.mode, "rest");

  const score = readiness?.score ?? 0;
  const band = readiness?.band ?? "steady";
  const weightRows = resolveWeightRows(readiness?.weights);
  const showRecoverNotice = Boolean(readiness && (readiness.band === "recover" || readiness.suggests_recovery_scale));
  const badgeTone = band === "recover" ? "warning" : band === "primed" ? "success" : "ai";

  return (
    <VitalSurface elevated style={styles.card}>
      <View
        style={[
          styles.heroRow,
          {
            flexDirection: stackHero ? "column" : "row",
            alignItems: stackHero ? "stretch" : "center",
          },
        ]}
      >
        <View style={stackHero ? { alignSelf: "center" } : undefined}>
          <ProgressRing
            testID="rest-readiness-ring"
            size={110}
            progress={readiness ? score / 100 : 0}
            color={restTokens.accent}
            label={readiness ? String(score) : "--"}
            sublabel="/ 100"
          />
        </View>
        <View style={{ flex: 1, gap: SPACING.xs + 2 }}>
          <View style={styles.titleRow}>
            <HeartPulse size={16} color={restTokens.accent} />
            <Text style={[TYPE.caption, { color: restTokens.accent, fontWeight: "700" }]}>
              {i18n.t("rest.readinessTitle").toUpperCase()}
            </Text>
            {readiness ? <Badge testID="rest-band-badge" tone={badgeTone} label={formatReadinessBand(band)} /> : null}
          </View>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {readiness ? readiness.recommendation : "Complete a 30-second morning check-in"}
          </Text>
          <VitalButton
            testID="rest-open-readiness-btn"
            label={readiness ? i18n.t("rest.updateReadiness") : i18n.t("rest.checkReadiness")}
            variant="secondary"
            compact
            onPress={onOpenCheckin}
          />
        </View>
      </View>

      {showRecoverNotice ? (
        <Banner
          testID="rest-recover-notice"
          tone="info"
          title="Suggests lighter training today"
          message={i18n.t("rest.recoverNotice")}
        />
      ) : null}

      <View testID="rest-weights-breakdown" style={styles.weightsBox}>
        <Text style={[TYPE.caption, { color: palette.textSecondary, fontWeight: "700" }]}>
          {i18n.t("rest.weightsTitle")}
        </Text>
        {weightRows.map((item) => {
          const pct = Math.round(item.weight * 100);
          return (
            <View key={item.key} style={styles.weightRow}>
              <View style={styles.weightHeader}>
                <Text style={[TYPE.caption, { color: palette.textPrimary }]}>{item.label}</Text>
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: restTokens.accent, fontWeight: "700" }]}>
                  {pct}%
                </Text>
              </View>
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={`${item.label} weight ${pct}%`}
                accessibilityValue={{ min: 0, max: 100, now: pct }}
                style={[styles.barTrack, { backgroundColor: palette.surface }]}
              >
                <View
                  style={[
                    styles.barFill,
                    { width: `${pct}%`, backgroundColor: restTokens.accent },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  heroRow: { gap: SPACING.lg },
  titleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.xs + 2 },
  weightsBox: { gap: SPACING.sm, paddingTop: SPACING.xs },
  weightRow: { gap: 4 },
  weightHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  barTrack: { height: 7, borderRadius: RADII.pill, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: RADII.pill },
});
