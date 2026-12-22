import React from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  Card,
  type CardVariant,
  NumberTicker,
  ProgressRing,
  SecondaryButton,
  SvgRingFallback,
  VitalSurface,
} from "@/src/components/ui";
import {
  type GallerySectionProps,
  scaledTypeStyle,
} from "@/src/components/dev-gallery/galleryTypes";
import { useTheme } from "@/src/context/ThemeContext";
import { type AuraDomain, getAuraDomainTokens, SPACING, TYPE } from "@/src/theme/tokens";

const CARD_VARIANTS: readonly {
  readonly variant: CardVariant;
  readonly domain: AuraDomain;
  readonly title: string;
}[] = [
  { variant: "hero", domain: "fuel", title: "Hero Card · Fuel" },
  { variant: "standard", domain: "flow", title: "Standard Card · Flow" },
  { variant: "compact", domain: "train", title: "Compact Card · Train" },
] as const;

export interface GalleryCardsAndRingsProps extends GallerySectionProps {
  readonly xpTotal: number;
  readonly onIncrementXp: (delta: number) => void;
}

export function GalleryCardsAndRings({
  fontScaleMultiplier,
  activeStateFilter,
  xpTotal,
  onIncrementXp,
}: GalleryCardsAndRingsProps) {
  const { palette } = useTheme();
  const isDisabled = activeStateFilter === "disabled";
  const isLoading = activeStateFilter === "loading";
  const isFocused = activeStateFilter === "focused";
  const errMsg = activeStateFilter === "error" ? "Sync pending retry" : undefined;

  const momentumSegments = [
    { key: "fuel", progress: 0.85, colors: getAuraDomainTokens(palette.mode, "fuel").gradient },
    { key: "flow", progress: 0.72, colors: getAuraDomainTokens(palette.mode, "flow").gradient },
    { key: "train", progress: 0.65, colors: getAuraDomainTokens(palette.mode, "train").gradient },
    { key: "rest", progress: 0.9, colors: getAuraDomainTokens(palette.mode, "rest").gradient },
  ] as const;

  return (
    <>
      <View style={styles.colGap}>
        {CARD_VARIANTS.map((item) => (
          <Card
            key={item.variant}
            variant={item.variant}
            domain={item.domain}
            disabled={isDisabled}
            loading={isLoading}
            focused={isFocused}
            error={errMsg}
            onPress={() => onIncrementXp(5)}
          >
            <Text
              style={[
                TYPE.bodyStrong,
                scaledTypeStyle(TYPE.bodyStrong, fontScaleMultiplier),
                { color: palette.textPrimary },
              ]}
            >
              {item.title}
            </Text>
            <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
              Tap surface to test interactive press feedback
            </Text>
          </Card>
        ))}
        <VitalSurface elevated style={styles.surfaceSample}>
          <Text style={[TYPE.secondary, { color: palette.textSecondary }]}>
            VitalSurface elevated container
          </Text>
        </VitalSurface>
      </View>

      <Card variant="standard">
        <View style={styles.colGap}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>RINGS &amp; TICKER</Text>
          <View style={styles.wrapRow}>
            <ProgressRing progress={0.78} label="78%" sublabel="Daily Goal" />
            <ProgressRing
              progress={0.78}
              label="78%"
              sublabel="Momentum"
              segments={momentumSegments}
            />
            <SvgRingFallback
              size={64}
              strokeWidth={7}
              clamped={0.62}
              strokeColor={palette.accentCyan}
              trackColor={palette.borderSubtle}
            />
          </View>
          <View style={styles.tickerRow}>
            <NumberTicker testID="gallery-xp-ticker" value={xpTotal} prefix="+" suffix=" XP" />
            <SecondaryButton
              label="Add +25 XP"
              compact
              onPress={() => onIncrementXp(25)}
            />
          </View>
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  colGap: { gap: SPACING.sm },
  surfaceSample: { padding: SPACING.md },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING.md },
  tickerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
});
