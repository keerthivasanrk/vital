import React, { useId, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CheckCircle2, ShieldCheck } from "lucide-react-native";
import { BillingRailBadge } from "@/src/components/marketplace/BillingRailBadge";
import { Badge } from "@/src/components/ui/Badge";
import { Banner } from "@/src/components/ui/Banner";
import { BottomSheet } from "@/src/components/ui/BottomSheet";
import { Chip } from "@/src/components/ui/Chip";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type EnrollmentCheckoutResponse,
  type MarketplaceOffer,
  type MarketplaceOfferPrice,
  vitalClient,
} from "@/src/lib/api";
import { formatBillingPeriod, formatOfferType } from "@/src/lib/copy";
import { computeGst18Breakdown, formatInrFromPaise, formatNumber } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface OfferPurchaseSheetProps {
  readonly visible: boolean;
  readonly offer: MarketplaceOffer | null;
  readonly coachDisplayName: string;
  readonly onClose: () => void;
  readonly onEnrolled: (enrollment: EnrollmentCheckoutResponse) => Promise<void> | void;
  readonly onOpenConsentGrant: (enrollment: EnrollmentCheckoutResponse) => void;
}

function OfferPurchaseBody({
  offer,
  onClose,
  onEnrolled,
  onOpenConsentGrant,
}: {
  readonly offer: MarketplaceOffer;
  readonly onClose: () => void;
  readonly onEnrolled: (enrollment: EnrollmentCheckoutResponse) => Promise<void> | void;
  readonly onOpenConsentGrant: (enrollment: EnrollmentCheckoutResponse) => void;
}) {
  const { palette } = useTheme();
  const attemptId = useId();
  const [selectedPriceId, setSelectedPriceId] = useState<string | null>(offer.prices[0]?.id ?? null);
  const [primaryGoal, setPrimaryGoal] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completed, setCompleted] = useState<EnrollmentCheckoutResponse | null>(null);

  const selectedPrice: MarketplaceOfferPrice | undefined =
    offer.prices.find((p) => p.id === selectedPriceId) ?? offer.prices[0];
  const gst = computeGst18Breakdown(
    selectedPrice?.amount_paise ?? 0,
    selectedPrice?.tax_inclusive ?? true
  );

  async function handleEnroll(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const intake: Record<string, unknown> = {};
      if (primaryGoal.trim()) intake.primary_goal = primaryGoal.trim();
      if (notes.trim()) intake.notes = notes.trim();
      const res = await vitalClient.enrollInOffer(
        {
          offer_id: offer.id,
          offer_price_id: selectedPrice?.id ?? null,
          billing_rail: offer.billing_rail,
          intake_answers: intake,
        },
        `enr_${offer.id}_${attemptId}`
      );
      setCompleted(res);
      await onEnrolled(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not complete enrollment.");
    } finally {
      setBusy(false);
    }
  }

  if (completed) {
    return (
      <View style={styles.section}>
        <VitalSurface elevated style={styles.confirmedBox}>
          <View style={styles.rowInline}>
            <CheckCircle2 size={18} color={palette.successText} />
            <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>You are enrolled</Text>
          </View>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            Your health data stays private and unticked by default. Choose whether to grant Coach
            Pass access now or later.
          </Text>
          <Badge
            tone={completed.is_sandbox ? "warning" : "cyan"}
            label={
              completed.is_sandbox
                ? "Sandbox Checkout Settled"
                : `Order ${completed.checkout_descriptor.order_id}`
            }
          />
        </VitalSurface>
        <VitalButton
          testID="post-enroll-manage-consent-btn"
          label="Configure Coach Pass Consent"
          onPress={() => onOpenConsentGrant(completed)}
        />
        <VitalButton label="Done" variant="secondary" onPress={onClose} />
      </View>
    );
  }

  return (
    <View style={styles.section} accessibilityState={{ busy }}>
      {errorMsg ? <Banner tone="error" message={errorMsg} /> : null}
      <BillingRailBadge rail={offer.billing_rail} isSandbox />

      {offer.prices.length > 1 ? (
        <View style={styles.priceList}>
          {offer.prices.map((price) => (
            <Chip
              key={price.id}
              label={`${formatInrFromPaise(price.amount_paise)} · ${formatBillingPeriod(price.billing_period)}`}
              selected={selectedPrice?.id === price.id}
              onPress={() => setSelectedPriceId(price.id)}
            />
          ))}
        </View>
      ) : null}

      <VitalInput
        testID="offer-intake-goal-input"
        label="Intake Questionnaire · Primary Focus (Optional)"
        placeholder="e.g., Building calisthenics consistency or home meals"
        value={primaryGoal}
        onChangeText={setPrimaryGoal}
      />
      <VitalInput
        testID="offer-intake-notes-input"
        label="Schedule or Preferences (Optional)"
        placeholder="e.g., Morning sessions, vegetarian home food"
        value={notes}
        onChangeText={setNotes}
        multiline
      />

      <VitalSurface testID="offer-gst-breakdown" elevated style={styles.breakdown}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
          TRANSPARENT INR PRICING ({formatNumber(offer.duration_weeks)} WEEKS)
        </Text>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>Subtotal</Text>
          <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatInrFromPaise(gst.subtotalPaise, { showDecimals: true })}
          </Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            GST (18% · {gst.taxInclusive ? "Included" : "Added"})
          </Text>
          <Text style={[TYPE.secondary, TABULAR_NUMS, { color: palette.textPrimary }]}>
            {formatInrFromPaise(gst.gstPaise, { showDecimals: true })}
          </Text>
        </View>
        <View style={[styles.totalRow, { borderTopColor: palette.divider }]}>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>Total</Text>
          <Text style={[TYPE.h3, TABULAR_NUMS, { color: palette.accentLimeText }]}>
            {formatInrFromPaise(gst.totalPaise)}
          </Text>
        </View>
      </VitalSurface>

      <View style={styles.policyRow}>
        <ShieldCheck size={16} color={palette.accentLimeText} />
        <Text style={[TYPE.caption, styles.policyText, { color: palette.textSecondary }]}>
          Refund policy: {offer.refund_policy_summary}. Expo Go settles via sandbox without native
          store binaries.
        </Text>
      </View>

      <VitalButton
        testID="offer-checkout-submit-btn"
        label={`Confirm Enrollment (${formatInrFromPaise(gst.totalPaise)})`}
        loading={busy}
        onPress={() => void handleEnroll()}
      />
    </View>
  );
}

export function OfferPurchaseSheet({
  visible,
  offer,
  coachDisplayName,
  onClose,
  onEnrolled,
  onOpenConsentGrant,
}: OfferPurchaseSheetProps) {
  return (
    <BottomSheet
      testID="offer-purchase-sheet"
      visible={visible}
      onClose={onClose}
      title={offer?.title ?? "Offer Enrollment"}
      subtitle={offer ? `${coachDisplayName} · ${formatOfferType(offer.offer_type)}` : undefined}
      maxHeight={620}
    >
      {visible && offer ? (
        <OfferPurchaseBody
          key={offer.id}
          offer={offer}
          onClose={onClose}
          onEnrolled={onEnrolled}
          onOpenConsentGrant={onOpenConsentGrant}
        />
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.md },
  confirmedBox: { gap: SPACING.sm },
  rowInline: { flexDirection: "row", alignItems: "center", gap: 8 },
  priceList: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  breakdown: { gap: 6 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    paddingTop: SPACING.xs,
    marginTop: 2,
  },
  policyRow: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  policyText: { flex: 1 },
});
