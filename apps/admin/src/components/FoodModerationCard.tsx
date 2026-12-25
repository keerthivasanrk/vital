"use client";

import type {
  ModerateFoodPayload,
  NutritionModerationQueue,
  ResolveFoodReportPayload,
} from "@/lib/api";
import { FoodReportModerationRow, PendingFoodModerationRow } from "./FoodModerationRows";

export interface FoodModerationCardProps {
  readonly queue: NutritionModerationQueue;
  readonly pendingKey: string | null;
  readonly isLoading: boolean;
  readonly onResolveReport: (reportId: string, payload: ResolveFoodReportPayload) => Promise<void>;
  readonly onModerateFood: (foodId: string, payload: ModerateFoodPayload) => Promise<void>;
}

export function FoodModerationCard({
  queue,
  pendingKey,
  isLoading,
  onResolveReport,
  onModerateFood,
}: FoodModerationCardProps) {
  const { open_reports, pending_foods, counts } = queue;
  const totalOpen = open_reports.length + pending_foods.length;

  return (
    <section className="card" aria-labelledby="heading-food-moderation">
      <div className="card-header">
        <h2 id="heading-food-moderation" className="section-title">
          Nutrition &amp; Food Moderation
        </h2>
        <span className="card-meta">
          {counts.open_reports} reports · {counts.pending_foods} pending foods
        </span>
      </div>

      {isLoading && totalOpen === 0 ? (
        <p className="card-meta">Loading nutrition moderation queue...</p>
      ) : totalOpen === 0 ? (
        <p className="card-meta">No open food error reports or pending custom foods.</p>
      ) : (
        <div className="stack-md">
          {open_reports.length > 0 && (
            <div className="stack-sm">
              <div className="field-label">Open Catalog Error Reports</div>
              {open_reports.map((report) => (
                <FoodReportModerationRow
                  key={report.id}
                  report={report}
                  pendingKey={pendingKey}
                  onResolve={onResolveReport}
                />
              ))}
            </div>
          )}

          {pending_foods.length > 0 && (
            <div className="stack-sm">
              <div className="field-label">Pending Custom Foods</div>
              {pending_foods.map((food) => (
                <PendingFoodModerationRow
                  key={food.id}
                  food={food}
                  pendingKey={pendingKey}
                  onModerate={onModerateFood}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
