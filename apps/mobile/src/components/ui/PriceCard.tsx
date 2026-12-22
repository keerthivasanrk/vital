import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { AlertCircle, Check } from "lucide-react-native";
import { Badge } from "@/src/components/ui/Badge";
import { useTheme } from "@/src/context/ThemeContext";
import { triggerHaptic } from "@/src/lib/haptics";
import { getAuraElevation, RADII, SPACING, TABULAR_NUMS, TYPE } from "@/src/theme/tokens";

export interface PriceCardProps {
  readonly tierName: string;
  readonly tagline: string;
  readonly priceLabel: string;
  readonly billingPeriod?: string;
  readonly features: readonly string[];
  readonly badge?: string;
  readonly currentPlan?: boolean;
  readonly ctaLabel: string;
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly focused?: boolean;
  readonly testID?: string;
}

export function PriceCard({
  tierName,
  tagline,
  priceLabel,
  billingPeriod,
  features,
  badge,
  currentPlan = false,
  ctaLabel,
  onSelect,
  disabled = false,
  loading = false,
  error,
  focused = false,
  testID,
}: PriceCardProps) {
  const { palette } = useTheme();
  const [ctaFocused, setCtaFocused] = useState(false);

  const errorText = error?.trim() ? error.trim() : null;
  const hasError = Boolean(errorText);
  const isBlocked = disabled || loading || currentPlan;
  const elevation = getAuraElevation(palette.mode, currentPlan ? "elevated" : "card");
  const isCardFocused = focused || ctaFocused;

  const borderColor = isCardFocused
    ? palette.accentCyan
    : hasError
      ? palette.error
      : currentPlan
        ? palette.accentLimeText
        : elevation.borderColor ?? palette.borderSubtle;

  return (
    <View
      testID={testID}
      accessibilityState={{ disabled, busy: loading }}
      style={[
        elevation,
        styles.card,
        {
          backgroundColor: currentPlan ? palette.surfaceElevated : palette.surface,
          borderColor,
          borderWidth: isCardFocused || hasError || currentPlan ? 2 : 1,
          opacity: disabled ? 0.48 : 1,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[TYPE.h2, styles.tierTitle, { color: palette.textPrimary }]}>{tierName}</Text>
        <View style={styles.badgeGroup}>
          {badge ? <Badge label={badge} tone="ai" /> : null}
          {currentPlan ? <Badge label="Current Plan" tone="lime" /> : null}
        </View>
      </View>

      <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{tagline}</Text>

      <View style={styles.priceRow}>
        <Text style={[TYPE.hero, TABULAR_NUMS, { color: palette.textPrimary }]}>{priceLabel}</Text>
        {billingPeriod ? (
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>{billingPeriod}</Text>
        ) : null}
      </View>

      <View style={[styles.divider, { backgroundColor: palette.divider }]} />

      <View style={styles.featureList}>
        {features.map((feature, index) => (
          <View key={`${index}-${feature}`} style={styles.featureRow}>
            <View style={styles.checkWrap} accessible={false}>
              <Check size={16} color={palette.successText} />
            </View>
            <Text style={[TYPE.secondary, styles.featureText, { color: palette.textPrimary }]}>
              {feature}
            </Text>
          </View>
        ))}
      </View>

      {errorText ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.errorBanner, { backgroundColor: palette.errorSoft, borderColor: palette.error }]}
        >
          <AlertCircle size={16} color={palette.errorText} />
          <Text style={[TYPE.caption, styles.errorText, { color: palette.errorText }]}>{errorText}</Text>
        </View>
      ) : null}

      <Pressable
        disabled={isBlocked}
        onPress={() => {
          if (isBlocked) return;
          triggerHaptic("light");
          onSelect();
        }}
        onFocus={() => setCtaFocused(true)}
        onBlur={() => setCtaFocused(false)}
        accessibilityRole="button"
        accessibilityLabel={currentPlan ? `${ctaLabel} (Current Plan)` : ctaLabel}
        accessibilityState={{ disabled: isBlocked, busy: loading }}
        style={({ pressed }) => [
          styles.ctaBtn,
          {
            backgroundColor: currentPlan ? palette.surface : palette.accentLime,
            borderColor: ctaFocused
              ? palette.accentCyan
              : currentPlan
                ? palette.borderSubtle
                : "transparent",
            borderWidth: ctaFocused ? 2 : currentPlan ? 1 : 0,
            opacity: disabled || currentPlan ? 0.65 : pressed ? 0.85 : 1,
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator
            size="small"
            color={currentPlan ? palette.textPrimary : palette.accentLimeInk}
          />
        ) : (
          <Text
            style={[
              TYPE.bodyStrong,
              styles.ctaLabel,
              { color: currentPlan ? palette.textSecondary : palette.accentLimeInk },
            ]}
          >
            {ctaLabel}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADII.lg, padding: SPACING.xl, gap: SPACING.md },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: SPACING.sm },
  tierTitle: { flexShrink: 1 },
  badgeGroup: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.xs },
  priceRow: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: SPACING.xs + 2 },
  divider: { height: 1 },
  featureList: { gap: SPACING.sm },
  featureRow: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.sm },
  checkWrap: { marginTop: 2 },
  featureText: { flex: 1 },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.xs + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  errorText: { flex: 1, fontWeight: "600" },
  ctaBtn: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaLabel: { textAlign: "center", flexShrink: 1 },
});