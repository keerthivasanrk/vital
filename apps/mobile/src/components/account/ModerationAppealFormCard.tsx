import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Send } from "lucide-react-native";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { ReportTargetType } from "@/src/lib/api";
import { formatAppealTargetType } from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

const APPEAL_TARGET_TYPES: readonly ReportTargetType[] = [
  "post",
  "clip",
  "story",
  "comment",
  "message",
] as const;

interface ModerationAppealFormCardProps {
  readonly targetType: ReportTargetType;
  readonly onSelectTargetType: (t: ReportTargetType) => void;
  readonly targetId: string;
  readonly onChangeTargetId: (val: string) => void;
  readonly reportId: string;
  readonly onChangeReportId: (val: string) => void;
  readonly reason: string;
  readonly onChangeReason: (val: string) => void;
  readonly formError: string | null;
  readonly submitting: boolean;
  readonly onSubmit: () => void;
}

export function ModerationAppealFormCard({
  targetType,
  onSelectTargetType,
  targetId,
  onChangeTargetId,
  reportId,
  onChangeReportId,
  reason,
  onChangeReason,
  formError,
  submitting,
  onSubmit,
}: ModerationAppealFormCardProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface testID="submit-appeal-card" elevated style={{ gap: SPACING.md }}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>Submit Appeal</Text>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        Appeals are reviewed fairly and never penalize your Rhythm or VITAL XP.
      </Text>
      {formError ? <ErrorBanner message={formError} /> : null}

      <View style={styles.chipRow}>
        {APPEAL_TARGET_TYPES.map((t) => {
          const active = targetType === t;
          return (
            <Pressable
              key={t}
              testID={`appeal-type-${t}`}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onSelectTargetType(t)}
              style={[
                styles.chip,
                { backgroundColor: active ? palette.accentAI : palette.surface },
              ]}
            >
              <Text
                style={[
                  TYPE.caption,
                  {
                    color: active
                      ? palette.mode === "dark"
                        ? "#0A1017"
                        : "#FFFFFF"
                      : palette.textPrimary,
                    fontWeight: "700",
                  },
                ]}
              >
                {formatAppealTargetType(t)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <VitalInput
        testID="appeal-target-id-input"
        label="Content / Item ID"
        placeholder="e.g. post-123"
        value={targetId}
        onChangeText={onChangeTargetId}
        autoCapitalize="none"
      />
      <VitalInput
        testID="appeal-report-id-input"
        label="Report ID (Optional)"
        placeholder="e.g. rep-456"
        value={reportId}
        onChangeText={onChangeReportId}
        autoCapitalize="none"
      />
      <VitalInput
        testID="appeal-reason-input"
        label="Reason for Review"
        placeholder="Share context so our safety team can re-evaluate fairly..."
        value={reason}
        onChangeText={onChangeReason}
        multiline
      />
      <VitalButton
        testID="submit-appeal-btn"
        label="Submit Appeal"
        loading={submitting}
        icon={<Send size={15} color={palette.accentLimeInk} />}
        onPress={onSubmit}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minWidth: 52,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
