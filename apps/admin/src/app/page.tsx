"use client";

import { AiTelemetryCard } from "@/components/AiTelemetryCard";
import { AuthBar } from "@/components/AuthBar";
import { EvidenceReviewCard } from "@/components/EvidenceReviewCard";
import { FeatureFlagsCard } from "@/components/FeatureFlagsCard";
import { FoodModerationCard } from "@/components/FoodModerationCard";
import { OverviewCards } from "@/components/OverviewCards";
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
    isAuthenticating,
    isLoading,
    pendingActionKey,
    error,
    handleLoginWithPassword,
    handleLoadWithJwt,
    handleRefresh,
    handleSignOut,
    handleLoadPreview,
    handleDecideEvidence,
    handleToggleFlag,
    handleResolveFoodReport,
    handleModerateFood,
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
            Verification Review · Content Moderation · AI Monitoring · Feature Governance
          </p>
        </div>
        {sessionUser && (
          <AuthBar
            sessionUser={sessionUser}
            isAuthenticating={isAuthenticating}
            isRefreshing={isLoading}
            onLoginPassword={handleLoginWithPassword}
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
          isAuthenticating={isAuthenticating}
          isRefreshing={isLoading}
          onLoginPassword={handleLoginWithPassword}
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
                Moderator scope active: overview KPIs, AI metrics, and feature flag kill-switches are restricted to admin accounts.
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
