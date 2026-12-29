import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Download, FileJson } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { DpdpExportResponse } from "@/src/lib/api";
import { formatExportJobStatus } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { formatLocalDate, formatLocalTime } from "@/src/lib/timezone";
import { SPACING, TYPE } from "@/src/theme/tokens";

interface DpdpExportCardProps {
  readonly exportJob: DpdpExportResponse | null;
  readonly exporting: boolean;
  readonly sharingExport: boolean;
  readonly onGenerateExport: () => void;
  readonly onShareExport: () => void;
}

export function DpdpExportCard({
  exportJob,
  exporting,
  sharingExport,
  onGenerateExport,
  onShareExport,
}: DpdpExportCardProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface testID="dpdp-export-card" style={styles.card}>
      <View style={styles.headerRow}>
        <FileJson size={18} color={palette.accentCyan} />
        <Text style={[TYPE.h3, { color: palette.textPrimary, flex: 1 }]}>
          {i18n.t("privacyLedger.exportTitle")}
        </Text>
        {exportJob ? (
          <Badge
            testID="dpdp-export-status-badge"
            tone={exportJob.status === "completed" ? "success" : "info"}
            label={formatExportJobStatus(exportJob.status)}
          />
        ) : null}
      </View>

      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
        {i18n.t("privacyLedger.exportSubtitle")}
      </Text>

      {exportJob ? (
        <VitalSurface elevated testID="dpdp-export-summary" style={styles.summaryBox}>
          <Text style={[TYPE.caption, { color: palette.accentCyan }]}>
            Job {exportJob.export_job_id.slice(0, 8)} ·{" "}
            {exportJob.download_expires_at
              ? `Expires ${formatLocalDate(exportJob.download_expires_at)} · ${formatLocalTime(exportJob.download_expires_at)}`
              : "Portable JSON archive"}
          </Text>
          {exportJob.data ? (
            <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
              Measurements: {formatNumber(exportJob.data.measurements_count)} · Meals:{" "}
              {formatNumber(exportJob.data.meals_count)} · Workouts:{" "}
              {formatNumber(exportJob.data.workouts_count)} · XP:{" "}
              {formatNumber(exportJob.data.xp_transactions_count)}
            </Text>
          ) : null}
        </VitalSurface>
      ) : null}

      <View style={styles.btnStack}>
        <VitalButton
          testID="privacy-export-generate-btn"
          label={i18n.t("privacyLedger.exportBtn")}
          variant="secondary"
          loading={exporting}
          icon={<Download size={16} color={palette.textPrimary} />}
          onPress={onGenerateExport}
        />
        {exportJob ? (
          <VitalButton
            testID="privacy-export-share-btn"
            label={i18n.t("privacyLedger.shareExportBtn")}
            variant="primary"
            loading={sharingExport}
            onPress={onShareExport}
          />
        ) : null}
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  summaryBox: { gap: 4 },
  btnStack: { gap: SPACING.sm },
});
