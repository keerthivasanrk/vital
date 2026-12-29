import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Chip } from "@/src/components/ui/Chip";
import { VitalModal } from "@/src/components/ui/Modal";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalInput } from "@/src/components/ui/VitalInput";
import { useTheme } from "@/src/context/ThemeContext";
import {
  type CoachOfferCreateInput,
  type CoachOfferPriceInput,
  type MarketplaceOffer,
  type MarketplaceOfferType,
  vitalClient,
} from "@/src/lib/api";
import { formatBillingPeriod, formatBillingRail, formatCoachSpecialty, formatOfferType } from "@/src/lib/copy";
import { SPACING, TYPE } from "@/src/theme/tokens";

const OFFER_TYPES: readonly MarketplaceOfferType[] = ["coach_pass", "crew", "blueprint", "sprint", "session"];
const SPECIALTIES = [
  "strength", "calisthenics", "running", "yoga", "nutrition", "mobility", "indian_meals", "medical_nutrition_therapy", "general_fitness",
] as const;
const BILLING_PERIODS: readonly CoachOfferPriceInput["billing_period"][] = [
  "monthly", "one_time", "weekly", "program", "annual",
];
const BILLING_RAILS: readonly NonNullable<CoachOfferCreateInput["billing_rail"]>[] = [
  "revenuecat_iap", "razorpay_route", "razorpay_subscriptions", "google_play_ucb",
];

export interface CoachOfferPublisherModalProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onPublished: (offer: MarketplaceOffer) => void;
}

export function CoachOfferPublisherModal({
  visible,
  onClose,
  onPublished,
}: CoachOfferPublisherModalProps) {
  const { palette } = useTheme();
  const [title, setTitle] = useState("");
  const [offerType, setOfferType] = useState<MarketplaceOfferType>("coach_pass");
  const [specialty, setSpecialty] = useState<string>("strength");
  const [billingPeriod, setBillingPeriod] = useState<CoachOfferPriceInput["billing_period"]>("monthly");
  const [billingRail, setBillingRail] =
    useState<NonNullable<CoachOfferCreateInput["billing_rail"]>>("revenuecat_iap");
  const [priceInr, setPriceInr] = useState("1999");
  const [weeks, setWeeks] = useState("4");
  const [summary, setSummary] = useState("");
  const [refundPolicy, setRefundPolicy] = useState("7-day transparent cancellation before first check-in");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handlePublish(): Promise<void> {
    if (busy) return;
    if (title.trim().length < 3) {
      setErrorMsg("Offer title must be at least 3 characters.");
      return;
    }
    const parsedInr = Number.parseFloat(priceInr.trim());
    if (!Number.isFinite(parsedInr) || parsedInr < 1 || parsedInr > 500000) {
      setErrorMsg("Enter a valid INR price between ₹1 and ₹5,00,000.");
      return;
    }
    const parsedWeeks = Number.parseInt(weeks.trim(), 10);
    if (Number.isNaN(parsedWeeks) || parsedWeeks < 1 || parsedWeeks > 52) {
      setErrorMsg("Duration must be between 1 and 52 weeks.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const created = await vitalClient.createCoachOffer({
        title: title.trim(),
        offer_type: offerType,
        specialty,
        modality: "hybrid",
        summary: summary.trim(),
        deliverables: ["Consent-first check-ins", "Zero-supplements guarantee"],
        refund_policy_summary: refundPolicy.trim() || "7-day transparent cancellation before first check-in",
        duration_weeks: parsedWeeks,
        billing_rail: billingRail,
        prices: [
          {
            billing_period: billingPeriod,
            currency: "INR",
            amount_paise: Math.round(parsedInr * 100),
            tax_inclusive: true,
          },
        ],
      });
      setTitle("");
      setSummary("");
      onPublished(created);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not publish coaching offer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <VitalModal
      testID="coach-offer-publisher-modal"
      visible={visible}
      onClose={onClose}
      title="Publish Coaching Offer"
      subtitle="Zero-supplements verified · MNT requires verified dietitian credential"
      error={errorMsg ?? undefined}
      loading={busy}
      footer={
        <VitalButton
          testID="offer-pub-submit-btn"
          label="Publish Offer"
          loading={busy}
          onPress={() => void handlePublish()}
        />
      }
    >
      <VitalInput
        testID="offer-pub-title-input"
        label="Offer Title"
        placeholder="e.g., 4-Week Calisthenics Rhythm"
        value={title}
        onChangeText={setTitle}
      />

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>OFFER FORMAT (5 TYPES)</Text>
      <View style={styles.chips}>
        {OFFER_TYPES.map((type) => (
          <Chip
            key={type}
            testID={`offer-pub-type-${type}`}
            label={formatOfferType(type)}
            selected={offerType === type}
            onPress={() => setOfferType(type)}
          />
        ))}
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SPECIALTY</Text>
      <View style={styles.chips}>
        {SPECIALTIES.map((spec) => (
          <Chip
            key={spec}
            testID={`offer-pub-spec-${spec}`}
            label={formatCoachSpecialty(spec)}
            selected={specialty === spec}
            onPress={() => setSpecialty(spec)}
          />
        ))}
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>BILLING PERIOD</Text>
      <View style={styles.chips}>
        {BILLING_PERIODS.map((period) => (
          <Chip
            key={period}
            testID={`offer-pub-period-${period}`}
            label={formatBillingPeriod(period)}
            selected={billingPeriod === period}
            onPress={() => setBillingPeriod(period)}
          />
        ))}
      </View>

      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>BILLING RAIL</Text>
      <View style={styles.chips}>
        {BILLING_RAILS.map((rail) => (
          <Chip
            key={rail}
            testID={`offer-pub-rail-${rail}`}
            label={formatBillingRail(rail)}
            selected={billingRail === rail}
            onPress={() => setBillingRail(rail)}
          />
        ))}
      </View>

      <View style={styles.split}>
        <View style={styles.half}>
          <VitalInput
            testID="offer-pub-price-input"
            label="Price (INR, GST incl.)"
            keyboardType="number-pad"
            value={priceInr}
            onChangeText={setPriceInr}
          />
        </View>
        <View style={styles.half}>
          <VitalInput
            testID="offer-pub-weeks-input"
            label="Duration (Weeks)"
            keyboardType="number-pad"
            value={weeks}
            onChangeText={setWeeks}
          />
        </View>
      </View>

      <VitalInput
        testID="offer-pub-summary-input"
        label="Summary (Optional)"
        placeholder="Weekly feedback, adaptive pacing, zero shame"
        value={summary}
        onChangeText={setSummary}
        multiline
      />
      <VitalInput
        testID="offer-pub-refund-input"
        label="Refund Policy Summary"
        value={refundPolicy}
        onChangeText={setRefundPolicy}
      />
    </VitalModal>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  split: { flexDirection: "row", gap: SPACING.sm },
  half: { flex: 1 },
});
