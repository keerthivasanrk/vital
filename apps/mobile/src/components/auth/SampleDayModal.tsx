import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Droplets, Dumbbell, Flame, Utensils } from "lucide-react-native";
import { OFFLINE_SAMPLE_DAY } from "@/src/components/auth/sampleDayFallback";
import {
  Badge,
  Banner,
  Card,
  DemoBadge,
  MacroTriple,
  ProgressRing,
  SecondaryButton,
  VitalModal,
} from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { type SampleDayPayload, vitalClient } from "@/src/lib/api";
import { formatMissionStatus, formatModality } from "@/src/lib/copy";
import { formatHydrationChip, formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { getAuraDomainTokens, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface SampleDayModalProps {
  readonly visible: boolean;
  readonly onClose: () => void;
}

export function SampleDayModal({ visible, onClose }: SampleDayModalProps) {
  const { palette } = useTheme();
  const [sample, setSample] = useState<SampleDayPayload>(OFFLINE_SAMPLE_DAY);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    vitalClient
      .getSampleDay()
      .then((res) => {
        if (active) setSample(res);
      })
      .catch(() => {
        if (active) setSample(OFFLINE_SAMPLE_DAY);
      });
    return () => {
      active = false;
    };
  }, [visible]);

  const momentumPct = Math.round(Math.max(0, Math.min(100, sample.momentum_pct)));
  const segments = [
    { key: "fuel", progress: 0.72, colors: getAuraDomainTokens(palette.mode, "fuel").gradient },
    { key: "flow", progress: 0.67, colors: getAuraDomainTokens(palette.mode, "flow").gradient },
    { key: "train", progress: 0.45, colors: getAuraDomainTokens(palette.mode, "train").gradient },
    { key: "rest", progress: 0.9, colors: getAuraDomainTokens(palette.mode, "rest").gradient },
  ] as const;

  return (
    <VitalModal
      testID="sample-day-modal"
      visible={visible}
      onClose={onClose}
      title={i18n.t("welcome.sampleTitle")}
      subtitle={i18n.t("welcome.sampleSubtitle")}
      footer={<SecondaryButton label={i18n.t("welcome.sampleClose")} onPress={onClose} />}
    >
      <View style={styles.badgeStrip}>
        <DemoBadge visible={sample.is_demo} label={sample.demo_badge} />
        <Badge
          tone="cyan"
          icon={<Flame size={13} color={palette.accentCyan} />}
          label={i18n.t("welcome.sampleRhythm", {
            days: sample.rhythm_days,
            grace: sample.rhythm_grace_days_remaining,
          })}
        />
      </View>

      <Card variant="standard" style={styles.momentumCard}>
        <View style={styles.momentumRow}>
          <ProgressRing
            testID="sample-day-ring"
            size={96}
            strokeWidth={9}
            progress={momentumPct / 100}
            label={`${momentumPct}%`}
            sublabel="Momentum"
            segments={segments}
          />
          <View style={styles.momentumCopy}>
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              {i18n.t("welcome.sampleMomentum")}
            </Text>
            <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
              {sample.missions.length} daily check-ins balanced across Fuel, Flow, Train, and Rest.
            </Text>
          </View>
        </View>
      </Card>

      <Card variant="compact" domain="fuel" style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Utensils size={16} color={palette.accentLimeText} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {i18n.t("welcome.sampleFuel")}
          </Text>
        </View>
        <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textPrimary }]}>
          {formatNumber(sample.fuel.calories_consumed)} /{" "}
          {formatNumber(sample.fuel.calorie_range_min)}–{formatNumber(sample.fuel.calorie_range_max)}{" "}
          kcal
        </Text>
        <MacroTriple
          compact
          proteinG={sample.fuel.protein_g}
          proteinTargetG={sample.fuel.protein_target_g}
          carbsG={sample.fuel.carbs_g}
          carbsTargetG={sample.fuel.carbs_target_g}
          fatG={sample.fuel.fat_g}
          fatTargetG={sample.fuel.fat_target_g}
        />
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{sample.fuel.note}</Text>
      </Card>

      <Card variant="compact" domain="flow" style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Droplets size={16} color={palette.accentCyan} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            {i18n.t("welcome.sampleFlow")}
          </Text>
        </View>
        <View style={styles.flowRow}>
          <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatNumber(sample.flow.logged_ml)} / {formatNumber(sample.flow.target_ml)} ml
          </Text>
          <Badge tone="cyan" label={formatHydrationChip(sample.flow.quick_add_preview_ml)} />
        </View>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          {sample.flow.eah_caution}
        </Text>
      </Card>

      <Card variant="compact" domain="train" style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Dumbbell size={16} color={palette.accentAI} />
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
            {sample.train.title}
          </Text>
        </View>
        <View style={styles.flowRow}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {formatModality(sample.train.modality)} · {sample.train.duration_minutes} min
          </Text>
          <Badge tone="neutral" label={sample.train.status_label} />
        </View>
      </Card>

      <View style={styles.missionsWrap}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          {i18n.t("welcome.sampleMissions")}
        </Text>
        {sample.missions.map((mission) => {
          const statusLabel = mission.status_label || formatMissionStatus(mission.status);
          return (
            <View
              key={mission.id}
              style={[styles.missionRow, { borderBottomColor: palette.divider }]}
            >
              <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
                {mission.scheduled_time}
              </Text>
              <Text style={[TYPE.secondary, { color: palette.textPrimary, flex: 1 }]}>
                {mission.title}
              </Text>
              <Badge
                tone={mission.status === "done" ? "success" : "neutral"}
                label={statusLabel}
              />
            </View>
          );
        })}
      </View>

      <Banner tone="safety" message={sample.non_diagnostic_notice} />
    </VitalModal>
  );
}

const styles = StyleSheet.create({
  badgeStrip: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  momentumCard: { gap: SPACING.sm },
  momentumRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.md },
  momentumCopy: { flex: 1, minWidth: 160, gap: SPACING.xs },
  sectionCard: { gap: SPACING.xs + 2 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: SPACING.xs + 2 },
  flowRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  missionsWrap: { gap: SPACING.xs },
  missionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
