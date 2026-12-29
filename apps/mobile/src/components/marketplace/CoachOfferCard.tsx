import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Check } from "lucide-react-native";
import { BillingRailBadge } from "@/src/components/marketplace/BillingRailBadge";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { MarketplaceOffer } from "@/src/lib/api";
import { formatBillingPeriod, formatCoachSpecialty, formatOfferType } from "@/src/lib/copy";
import { formatInrFromPaise, formatNumber } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface CoachOfferCardProps {
  readonly offer: MarketplaceOffer;
  readonly onSelectEnroll: (offer: MarketplaceOffer) => void;
}

export function CoachOfferCard({ offer, onSelectEnroll }: CoachOfferCardProps) {
  const { palette } = useTheme();
  const primaryPrice = offer.prices[0];

  return (
    <VitalSurface testID={`offer-card-${offer.id}`} style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{offer.title}</Text>
          <View style={styles.badgeRow}>
            <Badge tone="lime" label={formatOfferType(offer.offer_type)} />
            <Badge tone="neutral" label={formatCoachSpecialty(offer.specialty)} />
            <Badge tone="neutral" label={`${formatNumber(offer.duration_weeks)}w`} />
          </View>
        </View>

        {primaryPrice ? (
          <View style={styles.priceBlock}>
            <Text style={[TYPE.h2, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {formatInrFromPaise(primaryPrice.amount_paise)}
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              {formatBillingPeriod(primaryPrice.billing_period)}
            </Text>
          </View>
        ) : null}
      </View>

      {offer.summary ? (
        <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{offer.summary}</Text>
      ) : null}

      <BillingRailBadge rail={offer.billing_rail} isSandbox={offer.is_demo} />

      {offer.deliverables.length > 0 ? (
        <View style={styles.deliverables}>
          {offer.deliverables.map((item, idx) => (
            <View key={`${idx}-${item}`} style={styles.delivRow}>
              <Check size={14} color={palette.accentLimeText} />
              <Text style={[TYPE.caption, styles.delivText, { color: palette.textPrimary }]}>
                {item}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={[TYPE.caption, { color: palette.textMuted }]}>
        Refund terms: {offer.refund_policy_summary}
      </Text>

      <VitalButton
        testID={`offer-enroll-btn-${offer.id}`}
        label="Enroll & Review Terms"
        compact
        onPress={() => onSelectEnroll(offer)}
      />
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  titleBlock: { flex: 1, minWidth: 180, gap: 6 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  priceBlock: { alignItems: "flex-end" },
  deliverables: { gap: 4 },
  delivRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  delivText: { flex: 1 },
});
