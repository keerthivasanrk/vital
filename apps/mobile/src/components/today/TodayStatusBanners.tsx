import React from "react";
import { StyleSheet, View } from "react-native";
import { Banner } from "@/src/components/ui/Banner";
import { DemoBadge } from "@/src/components/ui/DemoBadge";
import { Skeleton, SkeletonGroup } from "@/src/components/ui/Skeleton";
import { RADII, SPACING } from "@/src/theme/tokens";

export interface TodayStatusBannersProps {
  readonly showDemoBadge: boolean;
  readonly error: string | null;
  readonly isOfflineCached: boolean;
  readonly queuedEvidenceCount: number;
  readonly syncingQueue: boolean;
  readonly onRetryLoad: () => void;
  readonly onSyncOfflineQueue: () => void;
}

export function TodayStatusBanners({
  showDemoBadge,
  error,
  isOfflineCached,
  queuedEvidenceCount,
  syncingQueue,
  onRetryLoad,
  onSyncOfflineQueue,
}: TodayStatusBannersProps) {
  if (!showDemoBadge && !error && !isOfflineCached && queuedEvidenceCount === 0) {
    return null;
  }

  return (
    <View style={styles.stack}>
      {showDemoBadge ? <DemoBadge visible /> : null}

      {error ? (
        <Banner
          testID="today-error-banner"
          tone="error"
          title="Could not refresh Today"
          message={error}
          actionLabel="Retry"
          onAction={onRetryLoad}
        />
      ) : null}

      {isOfflineCached ? (
        <Banner
          testID="today-cached-banner"
          tone="info"
          message="Showing last synced Today snapshot while reconnecting."
        />
      ) : null}

      {queuedEvidenceCount > 0 ? (
        <Banner
          testID="today-offline-queue-banner"
          tone="warning"
          title={`Pending Sync (${queuedEvidenceCount})`}
          message="Live camera evidence captured offline is stored securely on-device and ready to upload."
          actionLabel={syncingQueue ? "Syncing..." : "Retry Sync"}
          onAction={onSyncOfflineQueue}
        />
      ) : null}
    </View>
  );
}

export function TodayLoadingSkeletons() {
  return (
    <View testID="today-loading-skeletons" style={styles.stack}>
      <Skeleton height={116} borderRadius={RADII.lg} />
      <SkeletonGroup lines={3} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.md },
});
