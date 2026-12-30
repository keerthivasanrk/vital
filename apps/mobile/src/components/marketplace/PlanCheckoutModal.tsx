import React, { useId, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ShieldCheck } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { VitalModal } from "@/src/components/ui/Modal";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type DiscountTier,
  type MembershipPlanItem,
  type SubscriptionCheckoutResponse,
  type SubscriptionState,
  vitalClient,
} from "@/src/lib/api";
import { formatBillingPeriod, formatBillingProvider } from "@/src/lib/copy";
import { formatInrFromPaise } from "@/src/lib/format";
import { trackTelemetryEvent } from "@/src/lib/telemetry";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface PlanCheckoutModalProps {
  readonly visible: boolean;
  readonly plan: MembershipPlanItem | null;
  readonly discountTier: DiscountTier;
  readonly activeProvider?: string;
  readonly onClose: () => void;
  readonly onSettled: (subscription: SubscriptionState) => Promise<void> | void;
}

function resolvePlanCode(plan: MembershipPlanItem): "plus" | "pro" | "plus_annual" {
  const code = plan.code ?? "";
  if (code === "pro" || code === "plus_annual" || code === "plus") return code;
  return "plus";
}

function PlanCheckoutBody({
  plan,
  discountTier,
  activeProvider,
  onClose,
  onSettled,
}: {
  readonly plan: MembershipPlanItem;
  readonly discountTier: DiscountTier;
  readonly activeProvider: string;
  readonly onClose: () => void;
  readonly onSettled: (subscription: SubscriptionState) => Promise<void> | void;
}) {
  const { palette } = useTheme();
  const attemptId = useId();
  const [session, setSession] = useState<SubscriptionCheckoutResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const basePaise = plan.price_paise ?? plan.price_inr * 100;
  const effectivePaise =
    discountTier === "student" && plan.discounts?.student_price_paise
      ? plan.discounts.student_price_paise
      : basePaise;
  const planCode = resolvePlanCode(plan);

  async function handleInitiate(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await vitalClient.checkoutSubscription(
        {
          plan_code: planCode,
          discount_tier: discountTier,
          complete_sandbox_now: false,
        },
        `plan_${planCode}_${attemptId}`
      );
      if (res.settled && res.subscription) {
        trackTelemetryEvent("offer_subscribed", {
          surface: "membership_plans",
          plan_code: planCode,
          billing_rail: res.provider ?? activeProvider,
        });
        await onSettled(res.subscription);
        return;
      }
      setSession(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not initiate checkout.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSandboxConfirm(): Promise<void> {
    if (busy || !session) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const rawTok = session.checkout_payload.sandbox_confirm_token;
      const confirmToken = typeof rawTok === "string" ? rawTok : null;
      const res = await vitalClient.confirmSubscriptionCheckout(
        {
          order_id: session.order_id,
          plan_code: planCode,
          confirm_token: confirmToken,
          provider: "sandbox",
          discount_tier: discountTier,
        },
        `plan_${planCode}_${attemptId}_cfm`
      );
      if (res.settled) {
        trackTelemetryEvent("offer_subscribed", {
          surface: "membership_plans",
          plan_code: planCode,
          billing_rail: "sandbox",
        });
        await onSettled(res.subscription);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not confirm sandbox checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.body} accessibilityState={{ busy }}>
      {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}

      <VitalSurface elevated style={styles.summaryBox}>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>Plan Total</Text>
          <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatInrFromPaise(session ? session.amount_paise : effectivePaise)}
          </Text>
        </View>
        {discountTier === "student" ? <Badge tone="lime" label="Student discount applied" /> : null}
        <Badge
          tone={(session?.provider ?? activeProvider) === "sandbox" ? "warning" : "cyan"}
          label={formatBillingProvider(session?.provider ?? activeProvider)}
        />
      </VitalSurface>

      {session ? (
        <VitalSurface style={styles.sessionBox}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            ORDER ID: {session.order_id}
          </Text>
          <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>
            {session.is_sandbox
              ? "Sandbox checkout session created. Tap Confirm Sandbox Payment below to test activation."
              : "Complete your purchase on the store or Razorpay prompt, then tap Restore Purchases on the plans screen."}
          </Text>
        </VitalSurface>
      ) : null}

      <View style={styles.noticeRow}>
        <ShieldCheck size={16} color={palette.accentLimeText} />
        <Text style={[TYPE.caption, styles.noticeText, { color: palette.textSecondary }]}>
          Expo Go uses sandbox checkout without native IAP binaries. Cancel anytime in 2 taps; core
          health tracking remains free forever.
        </Text>
      </View>

      {!session ? (
        <VitalButton
          testID="plan-checkout-initiate-btn"
          label={`Continue (${formatInrFromPaise(effectivePaise)})`}
          loading={busy}
          onPress={() => void handleInitiate()}
        />
      ) : session.is_sandbox ? (
        <VitalButton
          testID="plan-checkout-confirm-btn"
          label="Confirm Sandbox Payment"
          loading={busy}
          onPress={() => void handleSandboxConfirm()}
        />
      ) : (
        <VitalButton label="Close" variant="secondary" onPress={onClose} />
      )}
    </View>
  );
}

export function PlanCheckoutModal({
  visible,
  plan,
  discountTier,
  activeProvider = "sandbox",
  onClose,
  onSettled,
}: PlanCheckoutModalProps) {
  return (
    <VitalModal
      testID="plan-checkout-modal"
      visible={visible}
      onClose={onClose}
      title={plan ? `Confirm ${plan.name}` : "Confirm Plan"}
      subtitle={
        plan ? `${formatBillingPeriod(plan.billing_period)} convenience membership` : undefined
      }
    >
      {visible && plan ? (
        <PlanCheckoutBody
          key={`${plan.code ?? plan.name}:${discountTier}`}
          plan={plan}
          discountTier={discountTier}
          activeProvider={activeProvider}
          onClose={onClose}
          onSettled={onSettled}
        />
      ) : null}
    </VitalModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: SPACING.md },
  summaryBox: { gap: SPACING.xs },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: SPACING.sm,
  },
  sessionBox: { gap: SPACING.xs },
  noticeRow: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.xs },
  noticeText: { flex: 1 },
});
