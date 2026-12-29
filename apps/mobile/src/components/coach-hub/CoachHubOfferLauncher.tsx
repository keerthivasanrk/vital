import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { ExternalLink, Plus } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalButton } from "@/src/components/ui/VitalButton";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { MarketplaceOffer } from "@/src/lib/api";
import { formatBillingRail, formatOfferType } from "@/src/lib/copy";
import { formatInrFromPaise } from "@/src/lib/format";
import { SPACING, TYPE } from "@/src/theme/tokens";

export interface CoachHubOfferLauncherProps {
  readonly coachId: string;
  readonly publishedOffers: readonly MarketplaceOffer[];
  readonly onOpenPublisher: () => void;
  readonly onOpenStorefront: (coachId: string) => void;
}

export function CoachHubOfferLauncher({
  coachId,
  publishedOffers,
  onOpenPublisher,
  onOpenStorefront,
}: CoachHubOfferLauncherProps) {
  const { palette } = useTheme();

  return (
    <VitalSurface testID="coach-hub-offer-launcher" elevated style={styles.card}>
      <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
        Coaching Offers &amp; Storefront
      </Text>
      <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
        Publish 1:1 Coach Pass, Crew, Blueprint, Sprint, or Session offers.
      </Text>
      <View style={styles.actions}>
        <VitalButton
          testID="coach-hub-open-publisher-btn"
          label="Publish New Offer"
          compact
          icon={<Plus size={15} color={palette.accentLimeInk} />}
          onPress={onOpenPublisher}
        />
        <VitalButton
          testID="coach-hub-view-storefront-btn"
          label="Public Storefront"
          variant="secondary"
          compact
          icon={<ExternalLink size={15} color={palette.textPrimary} />}
          onPress={() => onOpenStorefront(coachId)}
        />
      </View>
      {publishedOffers.map((offer) => (
        <View
          key={offer.id}
          testID={`coach-hub-published-offer-${offer.id}`}
          style={[styles.publishedRow, { borderTopColor: palette.divider }]}
        >
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>{offer.title}</Text>
          <View style={styles.badgeRow}>
            <Badge tone="lime" label={formatOfferType(offer.offer_type)} />
            <Badge tone="cyan" label={formatBillingRail(offer.billing_rail)} />
            {offer.prices[0] ? (
              <Badge tone="neutral" label={formatInrFromPaise(offer.prices[0].amount_paise)} />
            ) : null}
          </View>
        </View>
      ))}
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  publishedRow: { borderTopWidth: 1, paddingTop: SPACING.xs, gap: 6 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
});
