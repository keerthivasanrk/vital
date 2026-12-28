"use client";

import type {
  FraudSignalFilter,
  FraudSignalTypeFilter,
  NotificationKillSwitchResult,
  NotificationMetricsSummary,
  VerificationFraudSignalItem,
} from "@/lib/api";
import { FraudSignalsCard } from "./FraudSignalsCard";
import { NotificationOpsCard } from "./NotificationOpsCard";

export interface Phase7OpsSectionProps {
  readonly isAdmin: boolean;
  readonly notificationMetrics: NotificationMetricsSummary | null;
  readonly lastKillSwitchResult: NotificationKillSwitchResult | null;
  readonly fraudSignals: readonly VerificationFraudSignalItem[];
  readonly fraudSignalsTotal: number;
  readonly openFraudSignalsCount: number;
  readonly fraudFilter: FraudSignalFilter;
  readonly fraudSignalTypeFilter: FraudSignalTypeFilter;
  readonly pendingKey: string | null;
  readonly phase7Error: string | null;
  readonly isLoading: boolean;
  readonly onToggleKillSwitch: (enabled: boolean, note: string) => Promise<boolean>;
  readonly onAcknowledgeFraudSignal: (signalId: string, note: string) => Promise<boolean>;
  readonly onChangeFraudFilter: (next: FraudSignalFilter) => void;
  readonly onChangeFraudTypeFilter: (next: FraudSignalTypeFilter) => void;
}

export function Phase7OpsSection({
  isAdmin,
  notificationMetrics,
  lastKillSwitchResult,
  fraudSignals,
  fraudSignalsTotal,
  openFraudSignalsCount,
  fraudFilter,
  fraudSignalTypeFilter,
  pendingKey,
  phase7Error,
  isLoading,
  onToggleKillSwitch,
  onAcknowledgeFraudSignal,
  onChangeFraudFilter,
  onChangeFraudTypeFilter,
}: Phase7OpsSectionProps) {
  return (
    <section aria-label="Notification Operations and Verification Anti-Cheat">
      {phase7Error && (
        <div className="card alert-error" role="alert" style={{ marginTop: 16, marginBottom: 0 }}>
          <span className="alert-title">Notifications / Anti-Cheat Error:</span>
          <span>{phase7Error}</span>
        </div>
      )}

      <div className="moderation-grid">
        {isAdmin && (
          <NotificationOpsCard
            metrics={notificationMetrics}
            lastKillSwitchResult={lastKillSwitchResult}
            pendingKey={pendingKey}
            isLoading={isLoading}
            onToggleKillSwitch={onToggleKillSwitch}
          />
        )}

        <FraudSignalsCard
          signals={fraudSignals}
          total={fraudSignalsTotal}
          openCount={openFraudSignalsCount}
          ackFilter={fraudFilter}
          typeFilter={fraudSignalTypeFilter}
          pendingKey={pendingKey}
          isLoading={isLoading}
          onChangeAckFilter={onChangeFraudFilter}
          onChangeTypeFilter={onChangeFraudTypeFilter}
          onAcknowledge={onAcknowledgeFraudSignal}
        />
      </div>
    </section>
  );
}
