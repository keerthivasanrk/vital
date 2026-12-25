import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Share2, Sparkles, Trophy } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalBottomSheet } from "@/src/components/ui/VitalBottomSheet";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { NewPersonalRecordAward, WorkoutSessionDetailResponse } from "@/src/lib/api";
import { formatPersonalRecordType, formatTrainingStyle } from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { i18n } from "@/src/lib/i18n";
import { formatPersonalRecordMetric } from "@/src/lib/trainPlayerMath";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

interface WorkoutFinishSheetProps {
  readonly visible: boolean;
  readonly session: WorkoutSessionDetailResponse | null;
  readonly prs: readonly NewPersonalRecordAward[];
  readonly sharing: boolean;
  readonly onShareFlexCard: () => void;
  readonly onClose: () => void;
}

export function WorkoutFinishSheet({
  visible,
  session,
  prs,
  sharing,
  onShareFlexCard,
  onClose,
}: WorkoutFinishSheetProps) {
  const { palette } = useTheme();
  if (!session) return null;
  const completedSetsCount = session.sets.filter((s) => s.completed).length;

  return (
    <VitalBottomSheet
      visible={visible}
      onClose={onClose}
      title="Session Complete"
      subtitle="Progress saved · Ready to celebrate cleanly"
    >
      {prs.length > 0 ? (
        <VitalSurface
          testID="workout-pr-celebration"
          elevated
          style={{ gap: SPACING.sm, borderColor: palette.accentLimeText }}
        >
          <View style={styles.row}>
            <Trophy size={18} color={palette.accentLimeText} />
            <Text style={[TYPE.h3, { color: palette.accentLimeText }]}>
              New Personal Record{prs.length > 1 ? "s" : ""}!
            </Text>
          </View>
          {prs.map((pr, idx) => (
            <View key={`${pr.exercise_name}-${pr.record_type}-${idx}`} style={styles.rowBetween}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary, flex: 1 }]}>
                {pr.exercise_name} · {formatPersonalRecordType(pr.record_type)}
              </Text>
              <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                {formatPersonalRecordMetric(pr.record_type, pr.value)}
              </Text>
            </View>
          ))}
        </VitalSurface>
      ) : null}

      <VitalSurface testID="workout-flex-card-preview" elevated style={{ gap: SPACING.sm }}>
        <View style={styles.rowBetween}>
          <Badge tone="ai" icon={<Sparkles size={13} color={palette.accentAIText} />} label="Flex Card Preview" />
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {formatTrainingStyle(session.training_style)}
          </Text>
        </View>
        <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{session.title}</Text>
        <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textSecondary }]}>
          {formatNumber(completedSetsCount)} completed set(s)
          {session.perceived_rpe ? ` · RPE ${formatNumber(session.perceived_rpe)}` : ""}
          {prs.length > 0 ? ` · ${formatNumber(prs.length)} PR(s)` : ""}
        </Text>
        <Text style={[TYPE.caption, { color: palette.textMuted }]}>
          Private body weight, waist, and meal logs stay hidden automatically.
        </Text>
      </VitalSurface>

      <VitalButton
        testID="share-flex-card-btn"
        label={i18n.t("train.shareFlexCard")}
        variant="ai"
        loading={sharing}
        icon={<Share2 size={16} color={palette.mode === "dark" ? "#0A1017" : "#FFFFFF"} />}
        onPress={onShareFlexCard}
      />
      <VitalButton label="Done" variant="secondary" onPress={onClose} />
    </VitalBottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  rowBetween: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
});
