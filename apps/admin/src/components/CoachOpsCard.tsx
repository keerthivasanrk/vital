"use client";

import {
  COACH_REVIEW_FILTERS,
  type AdminCoachReviewItem,
  type AdminOfferModerationItem,
  type CoachReviewFilter,
  type CoachReviewPayload,
  type OfferModeratePayload,
} from "@/lib/api";
import { CoachKycRow, OfferModerationRow } from "./CoachOfferModerationRows";

export interface CoachOpsCardProps {
  readonly coaches: readonly AdminCoachReviewItem[];
  readonly offers: readonly AdminOfferModerationItem[];
  readonly coachFilter: CoachReviewFilter;
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onChangeCoachFilter: (next: CoachReviewFilter) => void;
  readonly onReviewCoach: (coachId: string, payload: CoachReviewPayload) => Promise<boolean>;
  readonly onModerateOffer: (offerId: string, payload: OfferModeratePayload) => Promise<boolean>;
}

const FILTER_LABELS: Readonly<Record<CoachReviewFilter, string>> = {
  all: "All",
  pending: "Pending",
  verified: "Verified",
  rejected: "Rejected",
  suspended: "Suspended",
};

export function CoachOpsCard({
  coaches,
  offers,
  coachFilter,
  pendingKey,
  isLoading,
  onChangeCoachFilter,
  onReviewCoach,
  onModerateOffer,
}: CoachOpsCardProps) {
  const pendingCount = coaches.filter((c) => c.verification_status === "pending").length;

  return (
    <section className="card stack-md" aria-labelledby="heading-coach-ops">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 id="heading-coach-ops" className="section-title">
          Coach KYC, Credentials &amp; Offer Moderation
        </h2>
        <span className="card-meta">
          {coaches.length} coaches ({pendingCount} pending) · {offers.length} offers
        </span>
      </div>

      <div className="cluster" role="group" aria-label="Filter coaches by verification status">
        {COACH_REVIEW_FILTERS.map((filter) => {
          const active = coachFilter === filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={active}
              className={`btn pill-btn ${active ? "pill-btn-active" : ""}`}
              onClick={() => onChangeCoachFilter(filter)}
            >
              {FILTER_LABELS[filter]}
            </button>
          );
        })}
      </div>

      <div className="stack-sm">
        <div className="field-label">Coach Verification Queue</div>
        {isLoading && coaches.length === 0 ? (
          <p className="card-meta" style={{ margin: 0 }}>
            Loading coach KYC queue...
          </p>
        ) : coaches.length === 0 ? (
          <p className="card-meta" style={{ margin: 0 }}>
            No coach profiles match filter &ldquo;{coachFilter}&rdquo;.
          </p>
        ) : (
          coaches.map((coach) => (
            <CoachKycRow
              key={coach.id}
              coach={coach}
              pendingKey={pendingKey}
              onReviewCoach={onReviewCoach}
            />
          ))
        )}
      </div>

      <div className="stack-sm">
        <div className="field-label">Marketplace Offer Moderation</div>
        {isLoading && offers.length === 0 ? (
          <p className="card-meta" style={{ margin: 0 }}>
            Loading marketplace offers...
          </p>
        ) : offers.length === 0 ? (
          <p className="card-meta" style={{ margin: 0 }}>
            No coaching offers queued for moderation.
          </p>
        ) : (
          offers.map((offer) => (
            <OfferModerationRow
              key={offer.id}
              offer={offer}
              pendingKey={pendingKey}
              onModerateOffer={onModerateOffer}
            />
          ))
        )}
      </div>
    </section>
  );
}
