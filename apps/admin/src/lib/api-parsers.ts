import { parseVitaAiTelemetry, type VitaAiTelemetry } from "./apiParsersVita";
import { isRecord } from "./problem";

export type AdminRole = "admin" | "moderator" | "user" | string;

export interface AdminSessionUser {
  readonly id: string;
  readonly email: string | null;
  readonly display_name: string;
  readonly role: AdminRole;
}

export interface LoginTokenPair {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly token_type: string;
  readonly user_id: string;
  readonly role: AdminRole;
}

export interface AdminOverview {
  readonly users: { readonly total: number; readonly active: number };
  readonly engagement: {
    readonly meals_logged: number;
    readonly workouts_total: number;
    readonly posts: number;
  };
  readonly moderation: {
    readonly open_reports: number;
    readonly evidence_review_queue: number;
  };
  readonly commercial: {
    readonly paid_subscriptions: number;
    readonly estimated_mrr_inr: number;
  };
}

export interface AIMetrics {
  readonly verification: {
    readonly total_submissions: number;
    readonly accepted: number;
    readonly review_required: number;
    readonly avg_ai_confidence: number;
  };
  readonly vita?: VitaAiTelemetry;
}

export interface EvidenceQualityMetrics {
  readonly quality_ok?: boolean;
  readonly failure_reason?: string | null;
  readonly mean_brightness?: number;
  readonly laplacian_variance?: number;
  readonly leaderboard_verified?: boolean;
}

export interface EvidenceReviewItem {
  readonly evidence_id: string;
  readonly user_id: string;
  readonly activity_type: string;
  readonly ai_confidence: number;
  readonly is_demo: boolean;
  readonly provider_name: string;
  readonly quality_metrics: EvidenceQualityMetrics;
  readonly status: string;
  readonly created_at: string;
  readonly signed_media_url: string | null;
}

export interface EvidenceDetail {
  readonly evidence_id: string;
  readonly signed_media_url: string | null;
  readonly detected_objects: readonly string[];
  readonly sensor_supported: boolean;
  readonly is_demo: boolean;
  readonly provider_name: string;
  readonly leaderboard_verified: boolean;
  readonly quality_metrics: EvidenceQualityMetrics;
}

export interface ModerationReport {
  readonly id: string;
  readonly target_type: string;
  readonly target_id: string;
  readonly reason: string;
  readonly status: string;
  readonly created_at: string;
}

export interface FeatureFlagItem {
  readonly key: string;
  readonly enabled: boolean;
  readonly description: string;
}

function readRecord(obj: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = obj[key];
  return isRecord(value) ? value : {};
}

function readString(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const value = obj[key];
  return typeof value === "string" ? value : fallback;
}

function readOptionalString(obj: Record<string, unknown>, key: string): string | null {
  const value = obj[key];
  return typeof value === "string" && value.trim() ? value : null;
}

function readNumber(obj: Record<string, unknown>, key: string, fallback = 0): number {
  const value = obj[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readBoolean(obj: Record<string, unknown>, key: string, fallback = false): boolean {
  const value = obj[key];
  return typeof value === "boolean" ? value : fallback;
}

function parseQualityMetrics(raw: unknown): EvidenceQualityMetrics {
  if (!isRecord(raw)) {
    return {};
  }
  return {
    ...(typeof raw.quality_ok === "boolean" ? { quality_ok: raw.quality_ok } : {}),
    ...(typeof raw.failure_reason === "string" || raw.failure_reason === null
      ? { failure_reason: raw.failure_reason }
      : {}),
    ...(typeof raw.mean_brightness === "number" ? { mean_brightness: raw.mean_brightness } : {}),
    ...(typeof raw.laplacian_variance === "number"
      ? { laplacian_variance: raw.laplacian_variance }
      : {}),
    ...(typeof raw.leaderboard_verified === "boolean"
      ? { leaderboard_verified: raw.leaderboard_verified }
      : {}),
  };
}

export function parseAdminOverview(raw: Record<string, unknown>): AdminOverview {
  const users = readRecord(raw, "users");
  const engagement = readRecord(raw, "engagement");
  const moderation = readRecord(raw, "moderation");
  const commercial = readRecord(raw, "commercial");
  return {
    users: {
      total: readNumber(users, "total"),
      active: readNumber(users, "active"),
    },
    engagement: {
      meals_logged: readNumber(engagement, "meals_logged"),
      workouts_total: readNumber(engagement, "workouts_total"),
      posts: readNumber(engagement, "posts"),
    },
    moderation: {
      open_reports: readNumber(moderation, "open_reports"),
      evidence_review_queue: readNumber(moderation, "evidence_review_queue"),
    },
    commercial: {
      paid_subscriptions: readNumber(commercial, "paid_subscriptions"),
      estimated_mrr_inr: readNumber(commercial, "estimated_mrr_inr"),
    },
  };
}

export function parseAIMetrics(raw: Record<string, unknown>): AIMetrics {
  const verification = readRecord(raw, "verification");
  return {
    verification: {
      total_submissions: readNumber(verification, "total_submissions"),
      accepted: readNumber(verification, "accepted"),
      review_required: readNumber(verification, "review_required"),
      avg_ai_confidence: readNumber(verification, "avg_ai_confidence"),
    },
    ...(isRecord(raw.vita) ? { vita: parseVitaAiTelemetry(raw.vita) } : {}),
  };
}

export function parseEvidenceReviews(rows: readonly Record<string, unknown>[]): readonly EvidenceReviewItem[] {
  return rows.map((row) => ({
    evidence_id: readString(row, "evidence_id"),
    user_id: readString(row, "user_id"),
    activity_type: readString(row, "activity_type", "unknown"),
    ai_confidence: readNumber(row, "ai_confidence"),
    is_demo: readBoolean(row, "is_demo", false),
    provider_name: readString(row, "provider_name", "unknown"),
    quality_metrics: parseQualityMetrics(row.quality_metrics),
    status: readString(row, "status", "review_required"),
    created_at: readString(row, "created_at"),
    signed_media_url: readOptionalString(row, "signed_media_url"),
  }));
}

export function parseEvidenceDetail(raw: Record<string, unknown>): EvidenceDetail {
  const detectedRaw = raw.detected_objects;
  const detectedObjects = Array.isArray(detectedRaw)
    ? detectedRaw.filter((entry): entry is string => typeof entry === "string")
    : [];
  return {
    evidence_id: readString(raw, "evidence_id"),
    signed_media_url: readOptionalString(raw, "signed_media_url"),
    detected_objects: detectedObjects,
    sensor_supported: readBoolean(raw, "sensor_supported", false),
    is_demo: readBoolean(raw, "is_demo", false),
    provider_name: readString(raw, "provider_name", "unknown"),
    leaderboard_verified: readBoolean(raw, "leaderboard_verified", false),
    quality_metrics: parseQualityMetrics(raw.quality_metrics),
  };
}

export function parseModerationReports(
  rows: readonly Record<string, unknown>[]
): readonly ModerationReport[] {
  return rows.map((row) => ({
    id: readString(row, "id"),
    target_type: readString(row, "target_type"),
    target_id: readString(row, "target_id"),
    reason: readString(row, "reason"),
    status: readString(row, "status"),
    created_at: readString(row, "created_at"),
  }));
}

export function parseFeatureFlags(raw: Record<string, unknown>): readonly FeatureFlagItem[] {
  const rawItems = raw.items;
  if (!Array.isArray(rawItems)) {
    return [];
  }
  const items: FeatureFlagItem[] = [];
  for (const entry of rawItems) {
    if (!isRecord(entry)) {
      continue;
    }
    const key = readString(entry, "key");
    if (!key) {
      continue;
    }
    items.push({
      key,
      enabled: readBoolean(entry, "enabled", false),
      description: readString(entry, "description"),
    });
  }
  return items;
}
