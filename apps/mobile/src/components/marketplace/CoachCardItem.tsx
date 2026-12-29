import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BadgeCheck, MapPin, Star } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { DemoBadge } from "@/src/components/ui/DemoBadge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachSummary, MarketplaceOffer } from "@/src/lib/api";
import {
  formatCoachLanguage,
  formatCoachSpecialty,
  formatCoachVerification,
  formatOfferType,
} from "@/src/lib/copy";
import { formatInrFromPaise, formatNumber } from "@/src/lib/format";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface CoachCardItemProps {
  readonly coach: CoachSummary;
  readonly offers: readonly MarketplaceOffer[];
  readonly onPress: () => void;
}

export function CoachCardItem({ coach, offers, onPress }: CoachCardItemProps) {
  const { palette } = useTheme();
  const minPricePaise = offers.reduce<number | null>((min, offer) => {
    for (const p of offer.prices) {
      if (min === null || p.amount_paise < min) return p.amount_paise;
    }
    return min;
  }, null);
  const offerTypes = Array.from(new Set(offers.map((o) => o.offer_type)));

  return (
    <Pressable
      testID={`coach-card-${coach.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`View ${coach.display_name} storefront`}
      style={({ pressed }) => ({ opacity: pressed ? 0.88 : 1 })}
    >
      <VitalSurface elevated style={styles.card}>
        <View style={styles.topRow}>
          <View style={styles.nameBlock}>
            <Text style={[TYPE.h3, { color: palette.textPrimary }]}>{coach.display_name}</Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              {coach.seller_disclosure.seller_handle}
            </Text>
          </View>
          <View style={styles.badgeGroup}>
            <Badge
              tone="success"
              label={formatCoachVerification(coach.verification_status)}
              icon={<BadgeCheck size={12} color={palette.successText} />}
            />
            {coach.is_demo ? (
              <DemoBadge visible label={coach.demo_badge ?? "Demo Sample Coach"} />
            ) : null}
          </View>
        </View>

        {coach.headline ? (
          <Text style={[TYPE.secondary, { color: palette.textPrimary }]}>{coach.headline}</Text>
        ) : null}

        <View style={styles.metaRow}>
          {coach.city ? (
            <View style={styles.inlineIcon}>
              <MapPin size={13} color={palette.textMuted} />
              <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{coach.city}</Text>
            </View>
          ) : null}
          <View style={styles.inlineIcon}>
            <Star size={13} color={palette.accentLimeText} fill={palette.accentLimeText} />
            <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.textPrimary }]}>
              {coach.avg_rating.toFixed(1)} ({formatNumber(coach.review_count)})
            </Text>
          </View>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            {coach.languages.map(formatCoachLanguage).join(" · ")}
          </Text>
        </View>

        <View style={styles.chipRow}>
          {coach.specialties.slice(0, 3).map((spec) => (
            <Badge key={spec} tone="neutral" label={formatCoachSpecialty(spec)} />
          ))}
          {offerTypes.slice(0, 3).map((otype) => (
            <Badge key={otype} tone="cyan" label={formatOfferType(otype)} />
          ))}
        </View>

        <View style={styles.footerRow}>
          <Text style={[TYPE.bodyStrong, TABULAR_NUMS, { color: palette.accentLimeText }]}>
            {minPricePaise !== null
              ? `From ${formatInrFromPaise(minPricePaise)}`
              : `${formatNumber(coach.active_offers_count ?? offers.length)} offer(s)`}
          </Text>
          <Text style={[TYPE.callout, { color: palette.accentCyan }]}>View Storefront →</Text>
        </View>
      </VitalSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm, minHeight: 44 },
  topRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: SPACING.xs,
  },
  nameBlock: { flex: 1, minWidth: 160, gap: 2 },
  badgeGroup: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.md },
  inlineIcon: { flexDirection: "row", alignItems: "center", gap: 4 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  footerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: SPACING.xs,
  },
});
