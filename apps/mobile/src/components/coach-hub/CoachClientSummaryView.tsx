import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { EyeOff, Lock, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachClientSummaryResponse, CoachHubClientItem } from "@/src/lib/api";
import { formatConsentScope } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface CoachClientSummaryViewProps {
  readonly client: CoachHubClientItem;
  readonly summary: CoachClientSummaryResponse | null;
  readonly loading: boolean;
  readonly errorMsg: string | null;
  readonly onRetry: () => void;
}

function readNum(obj: Readonly<Record<string, unknown>> | undefined, key: string): number | null {
  const val = obj?.[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function readStr(obj: Readonly<Record<string, unknown>> | undefined, key: string): string | null {
  const val = obj?.[key];
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

export function CoachClientSummaryView({
  client,
  summary,
  loading,
  errorMsg,
  onRetry,
}: CoachClientSummaryViewProps) {
  const { palette } = useTheme();
  const hasConsent = client.consent_granted && client.granted_scopes.length > 0;

  if (!hasConsent) {
    return (
      <Banner
        testID="coach-client-awaiting-consent"
        tone="warning"
        icon={<Lock size={18} color={palette.warningText} />}
        title="Awaiting client Coach Pass consent"
        message="This client's meals, workouts, measurements, and check-ins remain private until they explicitly enable Coach Pass scopes."
      />
    );
  }

  if (loading && !summary) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="small" color={palette.accentLimeText} />
      </View>
    );
  }

  if (errorMsg) {
    return <ErrorBanner message={errorMsg} onRetry={onRetry} />;
  }

  if (!summary) return null;

  const workouts = summary.sections.workouts;
  const meals = summary.sections.meals;
  const measurements = summary.sections.measurements;
  const checkins = summary.sections.checkins;
  const hideMeasurements =
    !summary.include_body_metrics || summary.no_numbers_mode || Boolean(measurements?.numbers_hidden);
  const hideMealNumbers = summary.no_numbers_mode || Boolean(meals?.no_numbers_mode);

  return (
    <View testID="coach-client-consented-summary" style={styles.stack}>
      <Banner
        tone="info"
        icon={<ShieldCheck size={16} color={palette.info} />}
        message={summary.non_diagnostic_notice}
      />

      <View style={styles.badges}>
        {summary.granted_scopes.map((scope) => (
          <Badge key={scope} tone="lime" label={formatConsentScope(scope)} />
        ))}
        {summary.no_numbers_mode ? (
          <Badge
            testID="coach-client-no-numbers-badge"
            tone="ai"
            label="No-Numbers Mode"
            icon={<EyeOff size={12} color={palette.accentAIText} />}
          />
        ) : null}
      </View>

      {workouts ? (
        <VitalSurface testID="coach-summary-workouts" elevated style={styles.card}>
          <Text style={[TYPE.caption, { color: palette.accentLimeText }]}>WORKOUTS (7D / 30D)</Text>
          <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textPrimary }]}>
            Completed: {formatNumber(readNum(workouts, "completed_sessions_7d") ?? 0)} (7d) ·{" "}
            {formatNumber(readNum(workouts, "completed_sessions_30d") ?? 0)} (30d) ·{" "}
            {formatNumber(readNum(workouts, "total_active_minutes_7d") ?? 0)} active min
          </Text>
          {readStr(workouts, "latest_workout_title") ? (
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              Latest: {readStr(workouts, "latest_workout_title")}
            </Text>
          ) : null}
        </VitalSurface>
      ) : null}

      {meals ? (
        <VitalSurface testID="coach-summary-meals" elevated style={styles.card}>
          <Text style={[TYPE.caption, { color: palette.accentCyan }]}>MEALS &amp; NUTRITION</Text>
          {hideMealNumbers ? (
            <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
              Rhythm: {readStr(meals, "consistency_band") ?? "steady"} ·{" "}
              {formatNumber(readNum(meals, "days_with_meals_7d") ?? 0)} day(s) logged (numbers
              hidden)
            </Text>
          ) : (
            <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {formatNumber(readNum(meals, "meals_logged_7d") ?? 0)} meals (7d) · Avg{" "}
              {formatNumber(readNum(meals, "avg_daily_calories") ?? 0)} kcal ·{" "}
              {formatNumber(readNum(meals, "avg_daily_protein_g") ?? 0, { decimals: 1 })} g protein/day
            </Text>
          )}
        </VitalSurface>
      ) : null}

      {measurements ? (
        <VitalSurface testID="coach-summary-measurements" elevated style={styles.card}>
          <Text style={[TYPE.caption, { color: palette.accentAI }]}>MEASUREMENTS</Text>
          {hideMeasurements ? (
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              Body metrics hidden per client Coach Pass / No-Numbers preference (Status:{" "}
              {readStr(measurements, "adherence_status") ?? "logged"}).
            </Text>
          ) : (
            <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textPrimary }]}>
              Latest weight: {formatNumber(readNum(measurements, "latest_weight_kg") ?? 0, { decimals: 1 })} kg
              ({readStr(measurements, "weight_trend") ?? "baseline"})
            </Text>
          )}
        </VitalSurface>
      ) : null}

      {checkins ? (
        <VitalSurface testID="coach-summary-checkins" elevated style={styles.card}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SLEEP &amp; CHECK-INS</Text>
          <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textPrimary }]}>
            Sleep logs (7d): {formatNumber(readNum(checkins, "sleep_logs_7d") ?? 0)}
            {readNum(checkins, "sleep_avg_hours_7d") !== null
              ? ` · Avg ${formatNumber(readNum(checkins, "sleep_avg_hours_7d") ?? 0, { decimals: 1 })} h`
              : ""}
          </Text>
        </VitalSurface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.sm },
  loadingWrap: { paddingVertical: SPACING.lg, alignItems: "center" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  card: { gap: 4 },
});
