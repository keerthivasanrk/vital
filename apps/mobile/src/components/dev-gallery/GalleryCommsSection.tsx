import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  ActionCard,
  Card,
  ChatBubble,
  MediaTile,
  PriceCard,
} from "@/src/components/ui";
import { GalleryFeedbackShowcase } from "@/src/components/dev-gallery/GalleryFeedbackShowcase";
import {
  type GallerySectionProps,
  scaledTypeStyle,
} from "@/src/components/dev-gallery/galleryTypes";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

export function GalleryCommsSection({
  fontScaleMultiplier,
  activeStateFilter,
}: GallerySectionProps) {
  const { palette } = useTheme();
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [selectedTier, setSelectedTier] = useState<"free" | "plus">("free");

  const isDisabled = activeStateFilter === "disabled";
  const isLoading = activeStateFilter === "loading";
  const isFocused = activeStateFilter === "focused";
  const errMsg = activeStateFilter === "error" ? "Sync pending retry" : undefined;

  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[
          TYPE.h2,
          scaledTypeStyle(TYPE.h2, fontScaleMultiplier),
          { color: palette.textPrimary },
        ]}
      >
        Feedback, Media &amp; Comms
      </Text>

      <GalleryFeedbackShowcase onAction={setActionStatus} />

      <MediaTile
        uri={null}
        title="Dal Chawal Medium Bowl"
        subtitle="ICMR-NIN 2024 · Standard home richness"
        badge="Verified"
        placeholderLabel="Camera check-in evidence preview"
        disabled={isDisabled}
        loading={isLoading}
        focused={isFocused}
        error={errMsg}
        onPress={() => setActionStatus("Opened MediaTile preview")}
      />

      <Card variant="standard">
        <View style={styles.colGap}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>CHAT BUBBLES</Text>
          <ChatBubble role="system" message="VITA proposes plan changes before applying." />
          <ChatBubble
            role="user"
            message="Can we swap gym for a 20-min home session?"
            timestamp="14:10"
          />
          <ChatBubble
            role="assistant"
            message="Yes — swapping to Express Home Session preserves your Rhythm."
            toolStatus="Checked Train Blueprint"
            citationLabel="ACSM Guidelines"
            loading={isLoading}
            disabled={isDisabled}
            focused={isFocused}
          />
          <ChatBubble
            role="coach"
            message="Keep steady breathing between bodyweight rounds."
            error="Delivery interrupted"
            onRetry={() => setActionStatus("Retried coach message")}
          />
        </View>
      </Card>

      <ActionCard
        category="Train"
        domain="train"
        badgeLabel="Adapted"
        title="Express Home Session"
        description="20-minute bodyweight flow keeps your Rhythm steady today."
        primaryLabel="Start Session"
        onPrimary={() => setActionStatus("Started Express Home Session")}
        secondaryLabel="Planned Recovery Day"
        onSecondary={() => setActionStatus("Marked Planned Recovery Day")}
        onDismiss={() => setActionStatus("Dismissed ActionCard")}
        disabled={isDisabled}
        loading={isLoading}
        focused={isFocused}
        error={errMsg}
      />

      {actionStatus ? (
        <Text style={[TYPE.caption, { color: palette.successText }]}>{actionStatus}</Text>
      ) : null}

      <PriceCard
        tierName="Free"
        tagline="Core health tracking, safety guardrails, and DPDP privacy — never paywalled."
        priceLabel="₹0"
        billingPeriod="forever"
        features={[
          "Deterministic Fuel & Flow targets",
          "Rhythm grace days & Momentum",
          "Full DPDP data export",
        ]}
        currentPlan={selectedTier === "free"}
        ctaLabel={selectedTier === "free" ? "Active Plan" : "Switch to Free"}
        onSelect={() => setSelectedTier("free")}
      />
      <PriceCard
        tierName="Plus"
        tagline="Expanded history and coach collaboration — no upsell traps."
        priceLabel="₹99"
        billingPeriod="/ month"
        badge="Optional"
        features={["Extended bowl & meal history", "Extra Crew Sprint analytics"]}
        currentPlan={selectedTier === "plus"}
        ctaLabel={selectedTier === "plus" ? "Active Plan" : "Select Plus"}
        disabled={isDisabled}
        loading={isLoading}
        focused={isFocused}
        error={errMsg}
        onSelect={() => setSelectedTier("plus")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.md },
  colGap: { gap: SPACING.sm },
});
