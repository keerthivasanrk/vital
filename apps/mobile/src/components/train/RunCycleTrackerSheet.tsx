import React, { useMemo, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { Navigation } from "lucide-react-native";
import { RunCycleSplitsPreview } from "@/src/components/train/RunCycleSplitsPreview";
import { Chip } from "@/src/components/ui/Chip";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { getSwitchColors } from "@/src/components/ui/SettingsRow";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { vitalClient } from "@/src/lib/api";
import { formatActivityType } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import {
  type CardioModality,
  classifyPaceEffortZone,
  computePaceSecPerKm,
  computeSplitsFromTrackPoints,
  formatPaceMinPerKm,
  type TrackPoint,
} from "@/src/lib/runCycleMath";
import {
  buildSimulatedTrackPoints,
  getForegroundGpsAvailability,
} from "@/src/lib/sensors/locationBridge";
import { SPACING, TYPE } from "@/src/theme/tokens";

const CARDIO_MODALITIES: readonly CardioModality[] = ["running", "cycling", "walking"];

export function RunCycleTrackerSheet({
  visible,
  onClose,
  onSaved,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onSaved: (summaryMsg: string) => void;
}) {
  const { palette } = useTheme();
  const [modality, setModality] = useState<CardioModality>("running");
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [trackPoints, setTrackPoints] = useState<readonly TrackPoint[]>([]);
  const [distanceText, setDistanceText] = useState("3.2");
  const [durationText, setDurationText] = useState("18");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const gpsAvailability = useMemo(() => getForegroundGpsAvailability(), []);
  const trackSummary = useMemo(() => computeSplitsFromTrackPoints(trackPoints, 1), [trackPoints]);

  const effectiveDistanceKm =
    trackSummary.totalDistanceKm > 0 ? trackSummary.totalDistanceKm : parseFloat(distanceText) || 0;
  const effectiveDurationMin =
    trackSummary.totalDurationSeconds > 0
      ? Math.max(1, Math.round(trackSummary.totalDurationSeconds / 60))
      : parseInt(durationText, 10) || 0;
  const paceSec = computePaceSecPerKm(effectiveDistanceKm, effectiveDurationMin * 60);
  const speedKmh =
    effectiveDistanceKm > 0 && effectiveDurationMin > 0
      ? Math.round((effectiveDistanceKm / (effectiveDurationMin / 60)) * 100) / 100
      : 0;
  const effortZone = classifyPaceEffortZone({
    activityType: modality,
    speedKmh,
    paceSecPerKm: paceSec,
  });
  const switchColors = getSwitchColors(palette, palette.accentCyan);

  function handleSimulateRoute(): void {
    const simulated = buildSimulatedTrackPoints(modality);
    setTrackPoints(simulated);
    const summary = computeSplitsFromTrackPoints(simulated, 1);
    setDistanceText(String(summary.totalDistanceKm));
    setDurationText(String(Math.max(1, Math.round(summary.totalDurationSeconds / 60))));
  }

  async function handleSaveActivity(): Promise<void> {
    if (saving || effectiveDistanceKm <= 0 || effectiveDurationMin <= 0) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await vitalClient.logActivity({
        activity_type: modality,
        distance_km: Math.round(effectiveDistanceKm * 100) / 100,
        duration_minutes: effectiveDurationMin,
        sensor_supported: gpsEnabled && gpsAvailability.available,
        gps_summary: {
          pace_sec_per_km: paceSec,
          speed_kmh: speedKmh,
          splits: trackSummary.splits,
        },
      });
      onSaved(
        `Saved ${formatActivityType(modality)}: ${formatNumber(effectiveDistanceKm, { decimals: 2 })} km at ${formatPaceMinPerKm(paceSec)}.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save cardio activity.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title={i18n.t("train.cardioSplits")}
      subtitle="Haversine distance, km splits, and effort zones"
    >
      {errorMsg ? <ErrorBanner message={errorMsg} /> : null}
      <View style={styles.rowWrap}>
        {CARDIO_MODALITIES.map((item) => (
          <Chip
            key={item}
            testID={`cardio-modality-${item}`}
            domain="train"
            selected={modality === item}
            label={formatActivityType(item)}
            onPress={() => setModality(item)}
          />
        ))}
      </View>

      <VitalSurface elevated style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              Foreground GPS Capture
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              {gpsAvailability.statusLabel}
            </Text>
          </View>
          <Switch
            testID="gps-capture-switch"
            value={gpsEnabled}
            onValueChange={setGpsEnabled}
            trackColor={switchColors.trackColor}
            thumbColor={switchColors.thumbColor}
            ios_backgroundColor={switchColors.ios_backgroundColor}
          />
        </View>
        <VitalButton
          testID="simulate-gps-route-btn"
          label="Simulate GPS Split Route"
          variant="secondary"
          compact
          icon={<Navigation size={15} color={palette.accentCyan} />}
          onPress={handleSimulateRoute}
        />
      </VitalSurface>

      <View style={styles.rowWrap}>
        <View style={styles.inputCol}>
          <VitalInput
            testID="cardio-distance-input"
            label="Distance (km)"
            value={distanceText}
            onChangeText={(txt) => {
              setTrackPoints([]);
              setDistanceText(txt);
            }}
            keyboardType="numeric"
          />
        </View>
        <View style={styles.inputCol}>
          <VitalInput
            testID="cardio-duration-input"
            label="Duration (min)"
            value={durationText}
            onChangeText={(txt) => {
              setTrackPoints([]);
              setDurationText(txt);
            }}
            keyboardType="numeric"
          />
        </View>
      </View>

      <RunCycleSplitsPreview
        paceSecPerKm={paceSec}
        effortLabel={effortZone.label}
        trackPoints={trackPoints}
        splits={trackSummary.splits}
      />

      <VitalButton
        testID="save-cardio-activity-btn"
        label="Save Activity"
        loading={saving}
        onPress={() => void handleSaveActivity()}
      />
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  inputCol: { flex: 1, minWidth: 130 },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
});
