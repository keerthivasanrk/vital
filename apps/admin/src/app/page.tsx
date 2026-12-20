"use client";

import { useState } from "react";
import {
  apiFetch,
  type AdminOverview,
  type EvidenceReviewItem,
  type ModerationReport,
} from "@/lib/api";

interface AIMetrics {
  verification: {
    total_submissions: number;
    accepted: number;
    review_required: number;
    avg_ai_confidence: number;
  };
}

export default function AdminDashboardPage() {
  const [token, setToken] = useState("");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [reviews, setReviews] = useState<EvidenceReviewItem[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [aiMetrics, setAiMetrics] = useState<AIMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    setError(null);
    try {
      const [ov, rv, rp, ai] = await Promise.all([
        apiFetch<AdminOverview>("/admin/overview", token),
        apiFetch<EvidenceReviewItem[]>("/admin/verification/reviews", token),
        apiFetch<ModerationReport[]>("/admin/moderation/reports", token),
        apiFetch<AIMetrics>("/admin/ai-metrics", token),
      ]);
      setOverview(ov);
      setReviews(rv);
      setReports(rp);
      setAiMetrics(ai);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin data");
    }
  }

  async function decideEvidence(evidenceId: string, decision: "evidence_accepted" | "rejected") {
    await apiFetch(`/admin/verification/${evidenceId}/review`, token, {
      method: "POST",
      body: JSON.stringify({ decision, reason: `Reviewed via Admin Console (${decision})` }),
    });
    await loadAll();
  }

  async function hidePost(reportId: string) {
    await apiFetch(`/admin/moderation/reports/${reportId}/hide-post`, token, {
      method: "POST",
    });
    await loadAll();
  }

  return (
    <main className="container">
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0 }}>VITAL Admin Operations</h1>
          <p style={{ margin: "4px 0 0", color: "var(--muted)" }}>
            Verification Review · Content Moderation · AI Monitoring · Subscriptions
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            type="password"
            placeholder="Admin Bearer JWT"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              border: "1px solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)",
              width: 260,
            }}
          />
          <button className="btn btn-primary" onClick={loadAll}>
            Load Dashboard
          </button>
        </div>
      </header>

      {error && (
        <div className="card" style={{ borderColor: "var(--danger)", marginBottom: 16 }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {overview && (
        <section className="grid" style={{ marginBottom: 24 }}>
          <div className="card">
            <div style={{ color: "var(--muted)", fontSize: 13 }}>Users (Active / Total)</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>
              {overview.users.active} / {overview.users.total}
            </div>
          </div>
          <div className="card">
            <div style={{ color: "var(--muted)", fontSize: 13 }}>Meals & Workouts</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>
              {overview.engagement.meals_logged} / {overview.engagement.workouts_total}
            </div>
          </div>
          <div className="card">
            <div style={{ color: "var(--muted)", fontSize: 13 }}>Review Queue / Reports</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>
              {overview.moderation.evidence_review_queue} / {overview.moderation.open_reports}
            </div>
          </div>
          <div className="card">
            <div style={{ color: "var(--muted)", fontSize: 13 }}>Paid Subs & Est. MRR</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>
              {overview.commercial.paid_subscriptions} · ₹{overview.commercial.estimated_mrr_inr}
            </div>
          </div>
        </section>
      )}

      <section className="grid">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Camera Evidence Review Queue</h2>
          {reviews.length === 0 ? (
            <p style={{ color: "var(--muted)" }}>No evidence pending manual review.</p>
          ) : (
            reviews.map((item) => (
              <div
                key={item.evidence_id}
                style={{ padding: "10px 0", borderBottom: "1px solid var(--border)" }}
              >
                <div>
                  <strong>{item.activity_type}</strong> · Confidence: {item.ai_confidence}
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>
                  ID: {item.evidence_id}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    className="btn btn-primary"
                    onClick={() => decideEvidence(item.evidence_id, "evidence_accepted")}
                  >
                    Accept
                  </button>
                  <button
                    className="btn btn-danger"
                    onClick={() => decideEvidence(item.evidence_id, "rejected")}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Content Moderation Reports</h2>
          {reports.length === 0 ? (
            <p style={{ color: "var(--muted)" }}>No moderation reports.</p>
          ) : (
            reports.map((rep) => (
              <div key={rep.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
                <div>
                  <strong>{rep.target_type}</strong> ({rep.status})
                </div>
                <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 8 }}>
                  {rep.reason}
                </div>
                {rep.status === "open" && rep.target_type === "post" && (
                  <button className="btn btn-danger" onClick={() => hidePost(rep.id)}>
                    Hide Reported Post
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>AI Verification Telemetry</h2>
          {aiMetrics ? (
            <ul style={{ paddingLeft: 18, lineHeight: 1.8 }}>
              <li>Total Submissions: {aiMetrics.verification.total_submissions}</li>
              <li>Accepted: {aiMetrics.verification.accepted}</li>
              <li>Review Required: {aiMetrics.verification.review_required}</li>
              <li>Average AI Confidence: {aiMetrics.verification.avg_ai_confidence}</li>
            </ul>
          ) : (
            <p style={{ color: "var(--muted)" }}>Load dashboard to inspect AI model telemetry.</p>
          )}
        </div>
      </section>
    </main>
  );
}

