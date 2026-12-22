import React from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  AuraIllustration,
  Banner,
  type BannerTone,
  Card,
  EmptyState,
  ErrorBanner,
  type IllustrationKind,
  Skeleton,
  SkeletonBox,
  SkeletonGroup,
  ToastBanner,
  type ToastTone,
} from "@/src/components/ui";
import { useTheme } from "@/src/context/ThemeContext";
import { SPACING, TYPE } from "@/src/theme/tokens";

const TOAST_TONES: readonly { readonly tone: ToastTone; readonly message: string }[] = [
  { tone: "info", message: "Hydration log queued offline" },
  { tone: "success", message: "Meal saved · +20 XP" },
  { tone: "warning", message: "Estimated bowl range applied" },
  { tone: "error", message: "Sync failed · tap to retry" },
] as const;

const BANNER_SPECIMENS: readonly {
  readonly tone: BannerTone;
  readonly title: string;
  readonly message: string;
}[] = [
  {
    tone: "safety",
    title: "Clinical Notice",
    message: "VITAL targets are non-diagnostic and enforce adult safety floors.",
  },
  {
    tone: "info",
    title: "Conservative Mode",
    message: "Recovery grace days preserve your Rhythm without shame.",
  },
  {
    tone: "warning",
    title: "Single-Day Estimate",
    message: "Micronutrient totals reflect today only, not a deficiency diagnosis.",
  },
  {
    tone: "error",
    title: "Connection Lost",
    message: "Offline queue will sync automatically once online.",
  },
] as const;

const ILLUSTRATION_KINDS: readonly IllustrationKind[] = [
  "nutrition",
  "hydration",
  "workout",
  "community",
  "search",
  "celebration",
  "default",
] as const;

export function GalleryFeedbackShowcase({
  onAction,
}: {
  readonly onAction: (status: string) => void;
}) {
  const { palette } = useTheme();

  return (
    <>
      <View style={styles.colGap}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>INLINE TOAST BANNERS</Text>
        {TOAST_TONES.map((item) => (
          <ToastBanner
            key={item.tone}
            tone={item.tone}
            message={item.message}
            actionLabel={item.tone === "success" ? "Revert" : undefined}
            onAction={item.tone === "success" ? () => onAction("Inline Toast Revert") : undefined}
            onDismiss={() => onAction(`Dismissed ${item.tone} toast`)}
          />
        ))}
      </View>

      <View style={styles.colGap}>
        <Text style={[TYPE.caption, { color: palette.textSecondary }]}>BANNERS</Text>
        {BANNER_SPECIMENS.map((item) => (
          <Banner
            key={item.tone}
            tone={item.tone}
            title={item.title}
            message={item.message}
            actionLabel={item.tone === "safety" ? "Learn More" : undefined}
            onAction={item.tone === "safety" ? () => onAction("Opened Safety Registry") : undefined}
          />
        ))}
        <ErrorBanner
          message="Could not reach nutrition sync server."
          onRetry={() => onAction("Retried error banner")}
        />
      </View>

      <EmptyState
        title="Planned Recovery Day"
        description="Rest days count at 100% Momentum toward Weekly Healthy Days."
        illustration="nutrition"
        actionLabel="Explore Meals"
        onAction={() => onAction("Explored FUEL meals")}
      />

      <Card variant="standard">
        <View style={styles.colGap}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>
            ALL 7 AURA ILLUSTRATIONS
          </Text>
          <View style={styles.illustrationGrid}>
            {ILLUSTRATION_KINDS.map((kind) => (
              <View key={kind} style={styles.illustrationCell}>
                <AuraIllustration kind={kind} size={56} />
                <Text style={[TYPE.caption, { color: palette.textSecondary }]}>{kind}</Text>
              </View>
            ))}
          </View>
        </View>
      </Card>

      <Card variant="standard">
        <View style={styles.colGap}>
          <Text style={[TYPE.caption, { color: palette.textSecondary }]}>SKELETONS</Text>
          <View style={styles.skeletonRow}>
            <Skeleton variant="circle" width={44} height={44} />
            <View style={{ flex: 1, gap: SPACING.xs }}>
              <Skeleton variant="text" width="70%" height={14} />
              <SkeletonBox width="100%" height={28} />
            </View>
          </View>
          <SkeletonGroup lines={3} />
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  colGap: { gap: SPACING.sm },
  illustrationGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.md },
  illustrationCell: { alignItems: "center", gap: SPACING.xs, minWidth: 72 },
  skeletonRow: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
});
