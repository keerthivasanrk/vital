"use client";

import { useState } from "react";
import {
  formatInrFromPaise,
  resolveMediaUrl,
  type AdminCoachReviewItem,
  type AdminOfferModerationItem,
  type CoachReviewDecision,
  type CoachReviewPayload,
  type OfferModeratePayload,
  type OfferModerationStatus,
} from "@/lib/api";

export function statusBadgeClass(status: string): string {
  const norm = status.trim().toLowerCase();
  if (norm === "verified" || norm === "approved" || norm === "settled" || norm === "issued") {
    return "badge badge-accent";
  }
  if (norm === "rejected" || norm === "suspended" || norm === "voided" || norm === "refunded") {
    return "badge badge-danger";
  }
  return "badge badge-warning";
}

export function CoachKycRow({
  coach,
  pendingKey,
  onReviewCoach,
}: {
  readonly coach: AdminCoachReviewItem;
  readonly pendingKey: string | null;
  readonly onReviewCoach: (coachId: string, payload: CoachReviewPayload) => Promise<boolean>;
}) {
  const [note, setNote] = useState("");
  const isBusy = pendingKey !== null && pendingKey.startsWith(`coachReview:${coach.id}:`);

  async function submit(decision: CoachReviewDecision) {
    const ok = await onReviewCoach(coach.id, {
      decision,
      note: note.trim(),
      approve_credentials: decision === "verified",
      ...(decision === "verified" ? { pan_verified: Boolean(coach.pan_last4) } : {}),
    });
    if (ok) setNote("");
  }

  return (
    <article className="list-row stack-sm">
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <strong>{coach.display_name}</strong>
        <div className="cluster">
          {coach.is_demo && <span className="badge badge-warning">Demo Sample</span>}
          <span className={statusBadgeClass(coach.verification_status)}>
            {coach.verification_status}
          </span>
        </div>
      </div>

      <div className="card-meta">
        {coach.legal_name ? `${coach.legal_name} · ` : ""}
        {coach.city || "City N/A"}, {coach.country} · GSTIN: {coach.gstin ?? "Not provided"}
      </div>

      <div className="cluster">
        <span className={`badge ${coach.pan_verified ? "badge-accent" : "badge-warning"}`}>
          PAN: {coach.pan_masked ?? "Not provided"} ({coach.pan_verified ? "Verified" : "Unverified"})
        </span>
        <span className="badge">
          {coach.credentials.length} credential{coach.credentials.length === 1 ? "" : "s"}
        </span>
        {coach.specialties.length > 0 && (
          <span className="card-meta">{coach.specialties.join(", ")}</span>
        )}
      </div>

      {coach.credentials.length > 0 && (
        <div className="preview-box stack-sm">
          {coach.credentials.map((cred) => {
            const docUrl = resolveMediaUrl(cred.signed_document_url);
            return (
              <div
                key={cred.id}
                className="cluster"
                style={{ justifyContent: "space-between", fontSize: "0.8125rem" }}
              >
                <span>
                  <strong>{cred.credential_type}</strong>: {cred.title}
                  {cred.issuer ? ` (${cred.issuer}${cred.issued_year ? `, ${cred.issued_year}` : ""})` : ""}
                </span>
                <div className="cluster">
                  <span className={statusBadgeClass(cred.verification_status)}>
                    {cred.verification_status}
                  </span>
                  {docUrl && (
                    <a
                      href={docUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn"
                      style={{ minHeight: 36, padding: "4px 10px", fontSize: "0.75rem" }}
                    >
                      View Doc
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <input
        type="text"
        maxLength={500}
        className="input"
        aria-label={`Audit note for coach ${coach.display_name}`}
        placeholder="Audit note (e.g. RD credential & PAN verified)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        disabled={isBusy}
      />

      <div className="cluster">
        <button
          type="button"
          className="btn btn-primary"
          disabled={isBusy}
          onClick={() => void submit("verified")}
        >
          {pendingKey === `coachReview:${coach.id}:verified`
            ? "Approving..."
            : "Approve Verified Coach"}
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={isBusy}
          onClick={() => void submit("rejected")}
        >
          {pendingKey === `coachReview:${coach.id}:rejected` ? "Rejecting..." : "Reject"}
        </button>
        <button
          type="button"
          className="btn"
          disabled={isBusy}
          onClick={() => void submit("suspended")}
        >
          {pendingKey === `coachReview:${coach.id}:suspended` ? "Suspending..." : "Suspend"}
        </button>
      </div>
    </article>
  );
}

export function OfferModerationRow({
  offer,
  pendingKey,
  onModerateOffer,
}: {
  readonly offer: AdminOfferModerationItem;
  readonly pendingKey: string | null;
  readonly onModerateOffer: (offerId: string, payload: OfferModeratePayload) => Promise<boolean>;
}) {
  const [note, setNote] = useState("");
  const isBusy = pendingKey !== null && pendingKey.startsWith(`offerMod:${offer.id}:`);
  const leadPrice = offer.prices[0];

  async function submit(moderationStatus: OfferModerationStatus) {
    const ok = await onModerateOffer(offer.id, {
      moderation_status: moderationStatus,
      note: note.trim(),
    });
    if (ok) setNote("");
  }

  return (
    <article className="list-row stack-sm">
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <strong>{offer.title}</strong>
        <div className="cluster">
          {offer.is_demo && <span className="badge badge-warning">Demo</span>}
          <span className={statusBadgeClass(offer.moderation_status)}>
            {offer.moderation_status}
          </span>
          <span className="badge">{offer.is_active ? "Active" : "Hidden"}</span>
        </div>
      </div>

      <div className="card-meta">
        {offer.coach_display_name}
        {offer.coach_city ? ` (${offer.coach_city})` : ""} · {offer.offer_type} ·{" "}
        {offer.specialty || offer.category} · {offer.billing_rail}
        {leadPrice ? ` · ${formatInrFromPaise(leadPrice.amount_paise)}/${leadPrice.billing_period}` : ""}
      </div>

      <div className="cluster" style={{ alignItems: "stretch" }}>
        <input
          type="text"
          maxLength={500}
          className="input"
          style={{ flex: "1 1 180px" }}
          aria-label={`Moderation note for offer ${offer.title}`}
          placeholder="Moderation note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={isBusy}
        />
        {(["approved", "flagged", "suspended"] as const).map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={offer.moderation_status === status}
            className={`btn pill-btn ${
              status === "approved" && offer.moderation_status === status
                ? "pill-btn-active"
                : status === "suspended" && offer.moderation_status === status
                  ? "pill-btn-danger-active"
                  : ""
            }`}
            disabled={isBusy || offer.moderation_status === status}
            onClick={() => void submit(status)}
          >
            {status === "approved" ? "Approve" : status === "flagged" ? "Flag" : "Suspend"}
          </button>
        ))}
      </div>
    </article>
  );
}
