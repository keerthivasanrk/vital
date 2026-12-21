"use client";

import type { ModerationReport } from "@/lib/api";

export interface ModerationReportsCardProps {
  readonly reports: readonly ModerationReport[];
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onHidePost: (reportId: string) => Promise<void>;
}

export function ModerationReportsCard({
  reports,
  pendingKey,
  isLoading,
  onHidePost,
}: ModerationReportsCardProps) {
  const openCount = reports.filter((r) => r.status === "open").length;

  return (
    <section className="card" aria-labelledby="heading-moderation-reports">
      <div className="card-header">
        <h2 id="heading-moderation-reports" className="section-title">
          Content Moderation Reports
        </h2>
        <span className="card-meta">{openCount} open</span>
      </div>

      {isLoading && reports.length === 0 ? (
        <p className="card-meta">Loading moderation reports...</p>
      ) : reports.length === 0 ? (
        <p className="card-meta">No moderation reports in queue.</p>
      ) : (
        reports.map((rep) => {
          const isHiding = pendingKey === `hide:${rep.id}`;
          const canHide = rep.status === "open" && (rep.target_type === "post" || rep.target_type === "clip");

          return (
            <article key={rep.id} className="list-row stack-sm">
              <div className="cluster" style={{ justifyContent: "space-between" }}>
                <strong>{rep.target_type}</strong>
                <span className={`badge ${rep.status === "open" ? "badge-warning" : "badge-accent"}`}>
                  {rep.status}
                </span>
              </div>
              <div style={{ fontSize: "0.875rem" }}>{rep.reason}</div>
              <div className="mono-id">Target ID: {rep.target_id}</div>
              {canHide && (
                <div>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={isHiding}
                    onClick={() => void onHidePost(rep.id)}
                  >
                    {isHiding ? "Hiding..." : "Hide Reported Post"}
                  </button>
                </div>
              )}
            </article>
          );
        })
      )}
    </section>
  );
}
