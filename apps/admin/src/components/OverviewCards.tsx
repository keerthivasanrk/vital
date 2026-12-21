"use client";

import type { AdminOverview } from "@/lib/api";

export interface OverviewCardsProps {
  readonly overview: AdminOverview;
}

export function OverviewCards({ overview }: OverviewCardsProps) {
  return (
    <section className="grid-kpi" aria-label="Operations Overview KPIs">
      <div className="card">
        <div className="kpi-label">Users (Active / Total)</div>
        <div className="kpi-value">
          {overview.users.active.toLocaleString()} / {overview.users.total.toLocaleString()}
        </div>
      </div>
      <div className="card">
        <div className="kpi-label">Meals &amp; Workouts</div>
        <div className="kpi-value">
          {overview.engagement.meals_logged.toLocaleString()} / {overview.engagement.workouts_total.toLocaleString()}
        </div>
      </div>
      <div className="card">
        <div className="kpi-label">Review Queue / Open Reports</div>
        <div className="kpi-value">
          {overview.moderation.evidence_review_queue.toLocaleString()} /{" "}
          {overview.moderation.open_reports.toLocaleString()}
        </div>
      </div>
      <div className="card">
        <div className="kpi-label">Paid Subs &amp; Est. MRR</div>
        <div className="kpi-value">
          {overview.commercial.paid_subscriptions.toLocaleString()} · ₹
          {overview.commercial.estimated_mrr_inr.toLocaleString()}
        </div>
      </div>
    </section>
  );
}
