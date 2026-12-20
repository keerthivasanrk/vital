export const API_BASE =
  process.env.NEXT_PUBLIC_VITAL_API_URL ?? "http://localhost:8000/api/v1";

export interface AdminOverview {
  users: { total: number; active: number };
  engagement: { meals_logged: number; workouts_total: number; posts: number };
  moderation: { open_reports: number; evidence_review_queue: number };
  commercial: { paid_subscriptions: number; estimated_mrr_inr: number };
}

export interface EvidenceReviewItem {
  evidence_id: string;
  user_id: string;
  activity_type: string;
  ai_confidence: number;
  status: string;
  created_at: string;
}

export interface ModerationReport {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  status: string;
  created_at: string;
}

export async function apiFetch<T>(
  path: string,
  token: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as T;
}

