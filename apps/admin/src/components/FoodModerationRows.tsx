"use client";

import { useState } from "react";
import type {
  FoodErrorReportItem,
  ModerateFoodPayload,
  PendingCustomFoodItem,
  ResolveFoodReportPayload,
} from "@/lib/api";

interface MacroPatchDraft {
  readonly kcal: string;
  readonly protein: string;
  readonly carbs: string;
  readonly fat: string;
}

const EMPTY_PATCH: MacroPatchDraft = { kcal: "", protein: "", carbs: "", fat: "" };

const ISSUE_LABELS: Readonly<Record<string, string>> = {
  macro_mismatch: "Macro mismatch",
  incorrect_calories: "Calorie error",
  serving_weight: "Serving weight",
  missing_tag: "Missing dietary tag",
  allergen: "Allergen tag",
  accuracy: "Accuracy report",
};

function formatIssueLabel(raw: string): string {
  const key = raw.trim().toLowerCase();
  if (ISSUE_LABELS[key]) return ISSUE_LABELS[key];
  return key.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Accuracy report";
}

function formatBasisLabel(raw: string): string {
  return raw.trim().toLowerCase() === "raw" ? "Raw basis" : "Cooked basis";
}

function parseOptionalMetric(raw: string, label: string, max: number): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const val = Number(trimmed);
  if (!Number.isFinite(val) || val < 0 || val > max) {
    throw new Error(`${label} must be between 0 and ${max}.`);
  }
  return val;
}

export function FoodReportModerationRow({
  report,
  pendingKey,
  onResolve,
}: {
  readonly report: FoodErrorReportItem;
  readonly pendingKey: string | null;
  readonly onResolve: (reportId: string, payload: ResolveFoodReportPayload) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [patch, setPatch] = useState<MacroPatchDraft>(EMPTY_PATCH);
  const [err, setErr] = useState<string | null>(null);
  const resolving = pendingKey === `foodReport:${report.id}:resolved_updated`;
  const dismissing = pendingKey === `foodReport:${report.id}:dismissed`;
  const busy = resolving || dismissing;
  const hasSuggestion = Object.keys(report.suggested_correction).length > 0;

  async function submit(action: "resolved_updated" | "dismissed") {
    setErr(null);
    const trimmedNote = note.trim() || null;
    if (action === "dismissed") {
      await onResolve(report.id, { action, resolution_note: trimmedNote });
      return;
    }
    try {
      const kcal = parseOptionalMetric(patch.kcal, "Calories", 950);
      const protein = parseOptionalMetric(patch.protein, "Protein", 100);
      const carbs = parseOptionalMetric(patch.carbs, "Carbs", 100);
      const fat = parseOptionalMetric(patch.fat, "Fat", 100);
      if ((protein ?? 0) + (carbs ?? 0) + (fat ?? 0) > 105) {
        setErr("Combined protein, carbs, and fat per 100g cannot exceed 105g.");
        return;
      }
      await onResolve(report.id, {
        action,
        resolution_note: trimmedNote,
        calories_per_100g: kcal ?? null,
        protein_g_per_100g: protein ?? null,
        carbs_g_per_100g: carbs ?? null,
        fat_g_per_100g: fat ?? null,
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Invalid nutrition patch values.");
    }
  }

  return (
    <article className="list-row stack-sm">
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <strong>{report.canonical_name}</strong>
        <div className="cluster">
          <span className="badge">{formatIssueLabel(report.issue_type)}</span>
          <span className="badge badge-warning">Open</span>
        </div>
      </div>
      <div style={{ fontSize: "0.875rem" }}>{report.description}</div>
      {hasSuggestion && (
        <div className="card-meta">Suggested: {JSON.stringify(report.suggested_correction)}</div>
      )}
      <div className="mono-id">Food ID: {report.food_id}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
        {(
          [
            ["kcal", "kcal / 100g", "kcal"],
            ["protein", "Protein g / 100g", "P (g)"],
            ["carbs", "Carbs g / 100g", "C (g)"],
            ["fat", "Fat g / 100g", "F (g)"],
          ] as const
        ).map(([field, aria, ph]) => (
          <input
            key={field}
            type="number"
            step="0.1"
            min="0"
            className="input"
            aria-label={`${aria} for ${report.canonical_name}`}
            placeholder={ph}
            value={patch[field]}
            onChange={(e) => setPatch((prev) => ({ ...prev, [field]: e.target.value }))}
            disabled={busy}
          />
        ))}
      </div>
      <input
        type="text"
        maxLength={512}
        className="input"
        aria-label={`Resolution note for ${report.id}`}
        placeholder="Resolution note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        disabled={busy}
      />
      {err && (
        <div role="alert" style={{ color: "var(--danger-text)", fontSize: "0.8125rem" }}>
          {err}
        </div>
      )}
      <div className="cluster">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit("resolved_updated")}>
          {resolving ? "Resolving..." : "Resolve & Update"}
        </button>
        <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void submit("dismissed")}>
          {dismissing ? "Dismissing..." : "Dismiss"}
        </button>
      </div>
    </article>
  );
}

export function PendingFoodModerationRow({
  food,
  pendingKey,
  onModerate,
}: {
  readonly food: PendingCustomFoodItem;
  readonly pendingKey: string | null;
  readonly onModerate: (foodId: string, payload: ModerateFoodPayload) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const approving = pendingKey === `foodModerate:${food.id}:approve`;
  const rejecting = pendingKey === `foodModerate:${food.id}:reject`;
  const busy = approving || rejecting;

  return (
    <article className="list-row stack-sm">
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <strong>{food.canonical_name}</strong>
        <span className="badge badge-warning">Pending Review</span>
      </div>
      <div className="card-meta">
        {food.category} · {formatBasisLabel(food.nutrient_basis)} · {food.calories_per_100g ?? 0} kcal ·{" "}
        {food.protein_g_per_100g ?? 0}g P · {food.carbs_g_per_100g ?? 0}g C · {food.fat_g_per_100g ?? 0}g F / 100g
      </div>
      <div className="mono-id">Food ID: {food.id}</div>
      <input
        type="text"
        maxLength={512}
        className="input"
        aria-label={`Moderation note for ${food.canonical_name}`}
        placeholder="Moderation note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        disabled={busy}
      />
      <div className="cluster">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => void onModerate(food.id, { decision: "approve", note: note.trim() || null })}
        >
          {approving ? "Approving..." : "Approve"}
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={busy}
          onClick={() => void onModerate(food.id, { decision: "reject", note: note.trim() || null })}
        >
          {rejecting ? "Rejecting..." : "Reject"}
        </button>
      </div>
    </article>
  );
}
