import React, { useCallback } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { ArrowLeft, ShieldCheck, Users } from "lucide-react-native";
import { PlanCheckoutModal } from "@/src/components/marketplace/PlanCheckoutModal";
import { PlansCurrentSummaryCard } from "@/src/components/marketplace/PlansCurrentSummaryCard";
import { usePlansState } from "@/src/components/marketplace/usePlansState";
import { Banner } from "@/src/components/ui/Banner";
import { IconButton } from "@/src/components/ui/Button";
import { ErrorBanner } from "@/src/components/ui/ErrorBanner";
import { PriceCard } from "@/src/components/ui/PriceCard";
import { Toggle } from "@/src/components/ui/Toggle";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { MembershipPlanItem } from "@/src/lib/api";
import { formatInrFromPaise, formatNumber } from "@/src/lib/format";
import { formatLocalDate } from "@/src/lib/timezone";
import { SPACING, TYPE } from "@/src/theme/tokens";

function buildPlanFeatures(plan: MembershipPlanItem): string[] {
  const ent = plan.entitlements;
  if (!ent) {
    return ["Core health tracking & safety guardrails always included"];
  }
  const items = [
    "Core health tracking, safety floors, nutrition & workouts",
    `${formatNumber(ent.ai_food_scans_per_day)} AI food scans/day`,
    ent.ai_coach_unlimited
      ? "Expanded VITA Coach capacity (100 msgs/day)"
      : `${formatNumber(ent.coach_messages_per_day)} VITA Coach messages/day`,
    `${formatNumber(ent.vita_voice_minutes_per_day)} min/day VITA voice turns`,
  ];
  if (ent.weekly_pdf_reports || ent.advanced_health_analytics) {
    items.push("Weekly PDF summaries & analytics");
  }
  return items;
}

export default function PlansScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const state = usePlansState();
  const { loadAll } = state;

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  const sub = state.subscription;
  const isGrace = Boolean(sub?.is_grace_period || sub?.status === "grace_period");
  const graceEndText = sub?.grace_period_end ? formatLocalDate(sub.grace_period_end) : null;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <IconButton
          testID="plans-back-btn"
          variant="secondary"
          accessibilityLabel="Go back"
          icon={<ArrowLeft size={18} color={palette.textPrimary} />}
          onPress={() => router.back()}
        />
        <View style={styles.headerText}>
          <Text style={[TYPE.h2, { color: palette.textPrimary }]}>Membership &amp; Plans</Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Optional convenience perks · Core health stays free
          </Text>
        </View>
        <VitalButton
          testID="plans-coaches-link-btn"
          label="Coaches"
          variant="secondary"
          compact
          icon={<Users size={15} color={palette.accentCyan} />}
          onPress={() => router.push("/coaches")}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {state.errorMsg ? (
          <ErrorBanner message={state.errorMsg} onRetry={() => void loadAll()} />
        ) : null}

        {isGrace ? (
          <Banner
            testID="plans-grace-period-banner"
            tone="warning"
            title="Payment Grace Period Active"
            message={
              sub?.grace_warning ??
              `Convenience perks stay active during your 5-day grace window${graceEndText ? ` (through ${graceEndText})` : ""}.`
            }
          />
        ) : null}

        {state.statusMsg ? (
          <Banner testID="plans-status-banner" tone="info" message={state.statusMsg} />
        ) : null}

        {sub ? (
          <PlansCurrentSummaryCard
            subscription={sub}
            entitlements={state.entitlements}
            restoring={state.restoring}
            cancelStep={state.cancelStep}
            cancelling={state.cancelling}
            onRestore={() => void state.handleRestore()}
            onStartCancel={() => state.setCancelStep("confirm")}
            onKeepMembership={() => state.setCancelStep("idle")}
            onConfirmCancel={() => void state.handleConfirmCancel()}
          />
        ) : null}

        <VitalSurface testID="plans-free-core-card" style={styles.freeCoreCard}>
          <View style={styles.freeCoreHeader}>
            <ShieldCheck size={18} color={palette.accentLimeText} />
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
              Core Health Is Always Free
            </Text>
          </View>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Free always includes core health tracking, safety floors, nutrition &amp; workout logs,
            hydration guidance, and DPDP privacy controls.
          </Text>
        </VitalSurface>

        <Toggle
          testID="plans-student-toggle"
          label={`Student Discount (-${formatNumber(state.studentDiscountPct)}%)`}
          subtitle="Transparent educational pricing with zero countdown timers"
          value={state.discountTier === "student"}
          onValueChange={(next) => state.setDiscountTier(next ? "student" : "none")}
        />

        {state.loading && state.plans.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={palette.accentLimeText} />
          </View>
        ) : (
          state.plans.map((plan) => {
            const code = plan.code ?? plan.name.toLowerCase();
            const isFree = code === "free" || (plan.price_paise ?? plan.price_inr * 100) <= 0;
            const basePaise = plan.price_paise ?? plan.price_inr * 100;
            const effectivePaise =
              state.discountTier === "student" && plan.discounts?.student_price_paise
                ? plan.discounts.student_price_paise
                : basePaise;
            const isPaidInactive = sub?.status === "expired" || sub?.status === "refunded";
            const isCurrent = Boolean(
              sub &&
                (code === "free"
                  ? sub.plan_code === "free" || isPaidInactive
                  : sub.plan_code === code && !isPaidInactive)
            );
            const periodLabel =
              code === "free"
                ? "Forever"
                : plan.billing_period === "annual"
                  ? "/ year"
                  : "/ month";
            const annualBadge =
              code === "plus_annual" && state.annualSavingsPct > 0
                ? `Save ${formatNumber(state.annualSavingsPct)}%`
                : undefined;

            return (
              <PriceCard
                key={code}
                testID={`plan-card-${code}`}
                tierName={plan.name}
                tagline={plan.description ?? ""}
                priceLabel={formatInrFromPaise(effectivePaise)}
                billingPeriod={periodLabel}
                badge={annualBadge}
                features={buildPlanFeatures(plan)}
                currentPlan={isCurrent}
                disabled={isFree && !isCurrent}
                ctaLabel={
                  isCurrent
                    ? "Current Plan"
                    : isFree
                      ? "Included Forever"
                      : `Choose ${plan.name}`
                }
                onSelect={() => state.openCheckout(plan)}
              />
            );
          })
        )}
      </ScrollView>

      <PlanCheckoutModal
        visible={state.checkoutOpen}
        plan={state.selectedPlan}
        discountTier={state.discountTier}
        activeProvider={sub?.active_billing_provider ?? sub?.provider ?? "sandbox"}
        onClose={state.closeCheckout}
        onSettled={state.handleCheckoutSuccess}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.sm,
  },
  headerText: { flex: 1, gap: 2 },
  scroll: { padding: SPACING.xl, paddingTop: SPACING.sm, gap: SPACING.md, paddingBottom: 40 },
  freeCoreCard: { gap: SPACING.xs },
  freeCoreHeader: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  loadingWrap: { paddingVertical: SPACING.xxl, alignItems: "center" },
});
