"use client";

import { AiTelemetryCard } from "@/components/AiTelemetryCard";
import { AuthBar } from "@/components/AuthBar";
import { EvidenceReviewCard } from "@/components/EvidenceReviewCard";
import { FeatureFlagsCard } from "@/components/FeatureFlagsCard";
import { FoodModerationCard } from "@/components/FoodModerationCard";
import { OverviewCards } from "@/components/OverviewCards";
import { Phase7OpsSection } from "@/components/Phase7OpsSection";
import { Phase8CommerceSection } from "@/components/Phase8CommerceSection";
import { Phase9SecuritySection } from "@/components/Phase9SecuritySection";
import { Phase10AnalyticsSection } from "@/components/Phase10AnalyticsSection";
import { SocialModerationSection } from "@/components/SocialModerationSection";
import { useAdminDashboard } from "@/hooks/useAdminDashboard";

export default function AdminDashboardPage() {
  const {
    sessionUser,
    isAdmin,
    overview,
    reviews,
    detailsById,
    reports,
    appeals,
    openReportsCount,
    breachedReportsCount,
    priorityFilter,
    statusFilter,
    appealStatusFilter,
    actionError,
    isLoadingModeration,
    nutritionQueue,
    aiMetrics,
    featureFlags,
    notificationMetrics,
    lastKillSwitchResult,
    fraudSignals,
    fraudSignalsTotal,
    openFraudSignalsCount,
    fraudFilter,
    fraudSignalTypeFilter,
    phase7Error,
    isLoadingPhase7,
    phase8,
    phase9,
    phase10,
    mfaChallenge,
    isAuthenticating,
    isLoading,
    pendingActionKey,
    error,
    handleLoginWithPassword,
    handleSubmitMfaCode,
    handleCancelMfa,
    handleLoadWithJwt,
    handleRefresh,
    handleSignOut,
    handleLoadPreview,
    handleDecideEvidence,
    handleToggleFlag,
    handleResolveFoodReport,
    handleModerateFood,
    handleToggleKillSwitch,
    handleAcknowledgeFraudSignal,
    handleFraudFilterChange,
    handleFraudSignalTypeChange,
    handlePriorityFilterChange,
    handleStatusFilterChange,
    handleAppealStatusFilterChange,
    handleActionReport,
    handleResolveAppeal,
  } = useAdminDashboard();

  return (
    <main className="container">
      <header className="page-header">
        <div>
          <h1 className="page-title">VITAL Admin Operations</h1>
          <p className="page-subtitle">
            Verification Review · Content Moderation · Coach KYC &amp; Commerce · Security &amp; Audit Governance
          </p>
        </div>
        {sessionUser && (
          <AuthBar
            sessionUser={sessionUser}
            mfaChallenge={mfaChallenge}
            isAuthenticating={isAuthenticating}
            isRefreshing={isLoading}
            onLoginPassword={handleLoginWithPassword}
            onSubmitMfa={handleSubmitMfaCode}
            onCancelMfa={handleCancelMfa}
            onConnectJwt={handleLoadWithJwt}
            onRefresh={handleRefresh}
            onSignOut={handleSignOut}
          />
        )}
      </header>

      {error && (
        <div className="card alert-error" role="alert">
          <span className="alert-title">Error:</span>
          <span>{error}</span>
        </div>
      )}

      {!sessionUser ? (
        <AuthBar
          sessionUser={null}
          mfaChallenge={mfaChallenge}
          isAuthenticating={isAuthenticating}
          isRefreshing={isLoading}
          onLoginPassword={handleLoginWithPassword}
          onSubmitMfa={handleSubmitMfaCode}
          onCancelMfa={handleCancelMfa}
          onConnectJwt={handleLoadWithJwt}
          onRefresh={handleRefresh}
          onSignOut={handleSignOut}
        />
      ) : (
        <>
          {isAdmin && overview && <OverviewCards overview={overview} />}

          {!isAdmin && (
            <div className="card" style={{ marginBottom: 18 }}>
              <span className="card-meta">
                Moderator scope active: overview KPIs, AI metrics, notification ops, coach/finance commerce ops, security compliance, user RBAC, and feature flag kill-switches are restricted to admin accounts.
              </span>
            </div>
          )}

          <div className="grid-ops">
            <EvidenceReviewCard
              reviews={reviews}
              detailsById={detailsById}
              pendingKey={pendingActionKey}
              isLoading={isLoading}
              onLoadPreview={handleLoadPreview}
              onDecide={handleDecideEvidence}
            />

            <FoodModerationCard
              queue={nutritionQueue}
              pendingKey={pendingActionKey}
              isLoading={isLoading}
              onResolveReport={handleResolveFoodReport}
              onModerateFood={handleModerateFood}
            />

            {isAdmin && (
              <div className="stack-md">
                <AiTelemetryCard aiMetrics={aiMetrics} isLoading={isLoading} />
                <FeatureFlagsCard
                  flags={featureFlags}
                  pendingKey={pendingActionKey}
                  isLoading={isLoading}
                  onToggleFlag={handleToggleFlag}
                />
              </div>
            )}
          </div>

          <Phase7OpsSection
            isAdmin={isAdmin}
            notificationMetrics={notificationMetrics}
            lastKillSwitchResult={lastKillSwitchResult}
            fraudSignals={fraudSignals}
            fraudSignalsTotal={fraudSignalsTotal}
            openFraudSignalsCount={openFraudSignalsCount}
            fraudFilter={fraudFilter}
            fraudSignalTypeFilter={fraudSignalTypeFilter}
            pendingKey={pendingActionKey}
            phase7Error={phase7Error}
            isLoading={isLoading || isLoadingPhase7}
            onToggleKillSwitch={handleToggleKillSwitch}
            onAcknowledgeFraudSignal={handleAcknowledgeFraudSignal}
            onChangeFraudFilter={handleFraudFilterChange}
            onChangeFraudTypeFilter={handleFraudSignalTypeChange}
          />

          <Phase8CommerceSection
            isAdmin={isAdmin}
            isLoading={isLoading}
            pendingKey={pendingActionKey}
            phase8={phase8}
          />

          <Phase9SecuritySection
            isAdmin={isAdmin}
            currentUserId={sessionUser.id}
            isLoading={isLoading}
            pendingKey={pendingActionKey}
            phase9={phase9}
          />

          <Phase10AnalyticsSection
            isAdmin={isAdmin}
            isLoading={isLoading}
            pendingKey={pendingActionKey}
            phase10={phase10}
          />

          <SocialModerationSection
            reports={reports}
            appeals={appeals}
            openReportsCount={openReportsCount}
            breachedReportsCount={breachedReportsCount}
            priorityFilter={priorityFilter}
            statusFilter={statusFilter}
            appealStatusFilter={appealStatusFilter}
            pendingKey={pendingActionKey}
            actionError={actionError}
            isLoading={isLoading || isLoadingModeration}
            onChangePriorityFilter={handlePriorityFilterChange}
            onChangeStatusFilter={handleStatusFilterChange}
            onChangeAppealStatusFilter={handleAppealStatusFilterChange}
            onActionReport={handleActionReport}
            onResolveAppeal={handleResolveAppeal}
          />
        </>
      )}
    </main>
  );
}
