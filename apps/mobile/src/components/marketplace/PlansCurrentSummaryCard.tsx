import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { RotateCcw, ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { EntitlementsSummaryResponse, SubscriptionState } from "@/src/lib/api";
import {
  formatBillingProvider,
  formatSubscriptionPlan,
  formatSubscriptionStatus,
} from "@/src/lib/copy";
import { formatNumber } from "@/src/lib/format";
import { formatLocalDate } from "@/src/lib/timezone";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface PlansCurrentSummaryCardProps {
  readonly subscription: SubscriptionState;
  readonly entitlements: EntitlementsSummaryResponse | null;
  readonly restoring: boolean;
  readonly cancelStep: "idle" | "confirm";
  readonly cancelling: boolean;
  readonly onRestore: () => void;
  readonly onStartCancel: () => void;
  readonly onKeepMembership: () => void;
  readonly onConfirmCancel: () => void;
}

export function PlansCurrentSummaryCard({
  subscription,
  entitlements,
  restoring,
  cancelStep,
  cancelling,
  onRestore,
  onStartCancel,
  onKeepMembership,
  onConfirmCancel,
}: PlansCurrentSummaryCardProps) {
  const { palette } = useTheme();
  const effective = entitlements?.effective ?? subscription.entitlements;
  const providerKey = subscription.active_billing_provider ?? subscription.provider ?? "sandbox";
  const isPaidActive =
    subscription.plan_code !== "free" &&
    subscription.status !== "expired" &&
    subscription.status !== "refunded";
  const canCancel = isPaidActive && !subscription.cancel_at_period_end;
  const expiryLabel = subscription.current_period_end
    ? formatLocalDate(subscription.current_period_end)
    : "end of billing cycle";

  return (
    <VitalSurface testID="plans-current-summary" elevated style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>CURRENT MEMBERSHIP</Text>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>
            {formatSubscriptionPlan(subscription.plan_code)}
          </Text>
        </View>
        <View style={styles.badges}>
          <Badge
            testID="plans-status-badge"
            tone={subscription.is_grace_period ? "warning" : "lime"}
            label={formatSubscriptionStatus(subscription.status)}
          />
          <Badge
            testID="plans-provider-badge"
            tone={providerKey === "sandbox" ? "warning" : "cyan"}
            label={formatBillingProvider(providerKey)}
          />
        </View>
      </View>

      {subscription.cancel_at_period_end ? (
        <Text
          testID="plans-cancel-scheduled-note"
          style={[TYPE.secondary, { color: palette.textSecondary }]}
        >
          Scheduled to end on {expiryLabel}. Convenience perks remain active until then.
        </Text>
      ) : isPaidActive && subscription.current_period_end ? (
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
          Active through {expiryLabel}.
        </Text>
      ) : null}

      {effective ? (
        <View style={[styles.quotaGrid, { borderColor: palette.divider }]}>
          <View style={styles.quotaRow}>
            <ShieldCheck size={15} color={palette.accentLimeText} />
            <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
              Core health tracking &amp; safety guardrails: Always Active
            </Text>
          </View>
          <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textSecondary }]}>
            AI Food Scans: {formatNumber(effective.ai_food_scans_per_day)}/day · VITA Messages:{" "}
            {effective.ai_coach_unlimited
              ? "Expanded"
              : `${formatNumber(effective.coach_messages_per_day)}/day`}{" "}
            · VITA Voice: {formatNumber(effective.vita_voice_minutes_per_day)} min/day
          </Text>
        </View>
      ) : null}

      <View style={styles.actionsRow}>
        <VitalButton
          testID="plans-restore-btn"
          label="Restore Purchases"
          variant="secondary"
          compact
          loading={restoring}
          icon={<RotateCcw size={15} color={palette.textPrimary} />}
          onPress={onRestore}
        />
        {canCancel && cancelStep === "idle" ? (
          <VitalButton
            testID="plans-cancel-start-btn"
            label="Cancel Membership"
            variant="ghost"
            compact
            onPress={onStartCancel}
          />
        ) : null}
      </View>

      {canCancel && cancelStep === "confirm" ? (
        <View
          testID="plans-cancel-confirm-panel"
          style={[styles.confirmBox, { backgroundColor: palette.surfaceMuted, borderColor: palette.borderSubtle }]}
        >
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            Cancel at period end?
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Your convenience perks stay active through {expiryLabel}. Core health tracking, safety
            floors, nutrition &amp; workout logs remain free forever.
          </Text>
          <View style={styles.actionsRow}>
            <VitalButton
              testID="plans-cancel-confirm-btn"
              label="Confirm Cancel at Period End"
              variant="secondary"
              compact
              loading={cancelling}
              onPress={onConfirmCancel}
            />
            <VitalButton
              testID="plans-cancel-keep-btn"
              label="Keep Membership"
              variant="ghost"
              compact
              disabled={cancelling}
              onPress={onKeepMembership}
            />
          </View>
        </View>
      ) : null}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.md },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  titleWrap: { gap: 2 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  quotaGrid: { borderTopWidth: 1, paddingTop: SPACING.sm, gap: 4 },
  quotaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  confirmBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
});
