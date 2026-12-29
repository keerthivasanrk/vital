import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Briefcase, ChevronRight, CreditCard, Users } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { VitalSurface } from "@/src/components/ui/VitalSurface";
import { useTheme } from "@/src/context/ThemeContext";
import { formatSubscriptionPlan } from "@/src/lib/copy";
import { RADII, SPACING, TYPE } from "@/src/theme/tokens";

export interface YouMarketplaceCardProps {
  readonly planCode: string;
  readonly onOpenPlans: () => void;
  readonly onOpenCoaches: () => void;
  readonly onOpenCoachHub: () => void;
}

export function YouMarketplaceCard({
  planCode,
  onOpenPlans,
  onOpenCoaches,
  onOpenCoachHub,
}: YouMarketplaceCardProps) {
  const { palette } = useTheme();
  const planLabel = formatSubscriptionPlan(planCode || "free");
  const isPaid = planCode !== "free";

  return (
    <VitalSurface testID="you-marketplace-card" style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={[TYPE.bodyStrong, { color: palette.textPrimary }]}>
            Membership &amp; Coaching
          </Text>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            Core health stays free · Consent-first coaching &amp; optional plans
          </Text>
        </View>
        <Badge
          testID="you-current-plan-badge"
          tone={isPaid ? "lime" : "neutral"}
          label={planLabel}
        />
      </View>

      <View style={styles.links}>
        <Pressable
          testID="you-open-plans-btn"
          onPress={onOpenPlans}
          accessibilityRole="button"
          accessibilityLabel={`Membership & Plans (${planLabel})`}
          style={({ pressed }) => [
            styles.navRow,
            { backgroundColor: palette.surfaceElevated, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <CreditCard size={17} color={palette.accentLimeText} />
          <View style={styles.navText}>
            <Text style={[TYPE.callout, { color: palette.textPrimary }]}>
              Membership &amp; Plans
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              Current: {planLabel}
            </Text>
          </View>
          <ChevronRight size={17} color={palette.textMuted} />
        </Pressable>

        <Pressable
          testID="you-open-coaches-btn"
          onPress={onOpenCoaches}
          accessibilityRole="button"
          accessibilityLabel="Coach Marketplace"
          style={({ pressed }) => [
            styles.navRow,
            { backgroundColor: palette.surfaceElevated, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Users size={17} color={palette.accentCyan} />
          <View style={styles.navText}>
            <Text style={[TYPE.callout, { color: palette.textPrimary }]}>Coach Marketplace</Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              Verified coaches &amp; Coach Pass controls
            </Text>
          </View>
          <ChevronRight size={17} color={palette.textMuted} />
        </Pressable>

        <Pressable
          testID="you-open-coach-hub-btn"
          onPress={onOpenCoachHub}
          accessibilityRole="button"
          accessibilityLabel="Coach Hub"
          style={({ pressed }) => [
            styles.navRow,
            { backgroundColor: palette.surfaceElevated, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Briefcase size={17} color={palette.accentAIText} />
          <View style={styles.navText}>
            <Text style={[TYPE.callout, { color: palette.textPrimary }]}>Coach Hub</Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              KYC onboarding, offers &amp; consented check-ins
            </Text>
          </View>
          <ChevronRight size={17} color={palette.textMuted} />
        </Pressable>
      </View>
    </VitalSurface>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  titleBlock: { flex: 1, minWidth: 180, gap: 2 },
  links: { gap: SPACING.xs + 2 },
  navRow: {
    minHeight: 48,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  navText: { flex: 1, gap: 1 },
});
