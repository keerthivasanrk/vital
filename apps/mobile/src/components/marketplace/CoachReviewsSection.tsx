import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Badge } from "@/src/components/ui/Badge";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import type { CoachVerifiedReview } from "@/src/lib/api";
import { formatNumber } from "@/src/lib/format";
import { formatLocalDate } from "@/src/lib/timezone";
import { SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface CoachReviewsSectionProps {
  readonly reviews: readonly CoachVerifiedReview[];
}

export function CoachReviewsSection({ reviews }: CoachReviewsSectionProps) {
  const { palette } = useTheme();

  return (
    <View style={styles.wrap}>
      <Text style={[TYPE.h3, { color: palette.textPrimary }]}>
        Verified Client Reviews ({formatNumber(reviews.length)})
      </Text>
      {reviews.length === 0 ? (
        <EmptyState
          title="No verified reviews yet"
          description="Only clients with verified enrollments can leave a review."
        />
      ) : (
        reviews.map((rev) => (
          <VitalSurface key={rev.id} testID={`review-item-${rev.id}`} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
                {rev.author_display_name}
              </Text>
              <View style={styles.badgeRow}>
                {rev.is_verified_client ? <Badge tone="success" label="Verified Client" /> : null}
                <Text style={[TYPE.caption, TABULAR_NUMS, { color: palette.accentLimeText }]}>
                  ★ {formatNumber(rev.rating)}/5
                </Text>
              </View>
            </View>
            {rev.comment ? (
              <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{rev.comment}</Text>
            ) : null}
            <Text style={[TYPE.caption, { color: palette.textMuted }]}>
              {formatLocalDate(rev.created_at)}
            </Text>
          </VitalSurface>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACING.sm },
  card: { gap: SPACING.xs },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
});
