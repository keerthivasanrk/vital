import type {
  AppealResolveResult,
  ModerationActionResult,
  ModerationAppealItem,
  ModerationReportItem,
  ModerationTargetPreview,
} from "./moderationTypes";
import { isRecord } from "./problem";

export * from "./moderationTypes";

function readStr(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const val = obj[key];
  return typeof val === "string" ? val : fallback;
}

function readOptStr(obj: Record<string, unknown>, key: string): string | null {
  const val = obj[key];
  return typeof val === "string" && val.trim() ? val : null;
}

function readNum(obj: Record<string, unknown>, key: string, fallback = 0): number {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function readBool(obj: Record<string, unknown>, key: string, fallback = false): boolean {
  const val = obj[key];
  return typeof val === "boolean" ? val : fallback;
}

function optStrProp<K extends string>(
  obj: Record<string, unknown>,
  key: K
): Partial<Record<K, string | null>> {
  if (!(key in obj)) return {};
  const val = obj[key];
  return typeof val === "string" || val === null ? ({ [key]: val } as Partial<Record<K, string | null>>) : {};
}

function optBoolProp<K extends string>(
  obj: Record<string, unknown>,
  key: K
): Partial<Record<K, boolean>> {
  if (!(key in obj)) return {};
  const val = obj[key];
  return typeof val === "boolean" ? ({ [key]: val } as Partial<Record<K, boolean>>) : {};
}

export function parseTargetPreview(raw: unknown, fallbackTargetType: string): ModerationTargetPreview {
  if (!isRecord(raw)) {
    return { target_type: fallbackTargetType, exists: false };
  }
  const targetType = readStr(raw, "target_type", fallbackTargetType) || fallbackTargetType;
  return {
    target_type: targetType,
    exists: readBool(raw, "exists", false),
    ...optStrProp(raw, "author_user_id"),
    ...optStrProp(raw, "sender_user_id"),
    ...optStrProp(raw, "user_id"),
    ...optStrProp(raw, "post_id"),
    ...optStrProp(raw, "snippet"),
    ...optStrProp(raw, "display_name"),
    ...optStrProp(raw, "username"),
    ...optBoolProp(raw, "is_hidden"),
    ...optStrProp(raw, "visibility"),
    ...optBoolProp(raw, "expired"),
    ...optBoolProp(raw, "redacted_for_privacy"),
    ...optBoolProp(raw, "is_active"),
  };
}

export function parseModerationReportItem(row: Record<string, unknown>): ModerationReportItem | null {
  const id = readStr(row, "id").trim();
  if (!id) return null;
  const targetType = readStr(row, "target_type", "post");
  return {
    id,
    target_type: targetType,
    target_id: readStr(row, "target_id"),
    reason: readStr(row, "reason"),
    status: readStr(row, "status", "open"),
    priority_tier: readStr(row, "priority_tier", "standard_15d"),
    sla_due_at: readOptStr(row, "sla_due_at"),
    sla_remaining_minutes: Math.max(0, readNum(row, "sla_remaining_minutes", 0)),
    sla_breached: readBool(row, "sla_breached", false),
    resolution_action: readOptStr(row, "resolution_action"),
    resolution_note: readOptStr(row, "resolution_note"),
    resolved_at: readOptStr(row, "resolved_at"),
    moderator_user_id: readOptStr(row, "moderator_user_id"),
    target_preview: parseTargetPreview(row.target_preview, targetType),
    created_at: readStr(row, "created_at"),
  };
}

export function parseModerationReports(raw: unknown): readonly ModerationReportItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ModerationReportItem[] = [];
  for (const row of raw) {
    if (!isRecord(row)) continue;
    const parsed = parseModerationReportItem(row);
    if (parsed) items.push(parsed);
  }
  return items;
}

export function parseModerationAppealItem(row: Record<string, unknown>): ModerationAppealItem | null {
  const id = readStr(row, "id").trim();
  if (!id) return null;
  const targetType = readStr(row, "target_type", "post");
  const slaMins =
    typeof row.sla_remaining_minutes === "number" && Number.isFinite(row.sla_remaining_minutes)
      ? Math.max(0, row.sla_remaining_minutes)
      : undefined;
  const reviewerId = "reviewer_user_id" in row ? readOptStr(row, "reviewer_user_id") : undefined;
  return {
    id,
    report_id: readOptStr(row, "report_id"),
    appellant_user_id: readStr(row, "appellant_user_id"),
    target_type: targetType,
    target_id: readStr(row, "target_id"),
    reason: readStr(row, "reason"),
    status: readStr(row, "status", "pending"),
    sla_due_at: readOptStr(row, "sla_due_at"),
    sla_breached: readBool(row, "sla_breached", false),
    created_at: readStr(row, "created_at"),
    resolved_at: readOptStr(row, "resolved_at"),
    resolution_note: readOptStr(row, "resolution_note"),
    ...(slaMins !== undefined ? { sla_remaining_minutes: slaMins } : {}),
    ...(reviewerId !== undefined ? { reviewer_user_id: reviewerId } : {}),
    ...(isRecord(row.target_preview)
      ? { target_preview: parseTargetPreview(row.target_preview, targetType) }
      : {}),
  };
}

export function parseModerationAppeals(raw: unknown): readonly ModerationAppealItem[] {
  const rows = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.items)
      ? raw.items
      : null;
  if (!rows) return [];
  const items: ModerationAppealItem[] = [];
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const parsed = parseModerationAppealItem(row);
    if (parsed) items.push(parsed);
  }
  return items;
}

export function parseModerationActionResult(raw: unknown): ModerationActionResult {
  const src = isRecord(raw) ? raw : {};
  return {
    report_id: readStr(src, "report_id"),
    target_type: readStr(src, "target_type"),
    target_id: readStr(src, "target_id"),
    status: readStr(src, "status"),
    resolution_action: readOptStr(src, "resolution_action"),
    resolution_note: readOptStr(src, "resolution_note"),
    resolved_at: readOptStr(src, "resolved_at"),
  };
}

export function parseAppealResolveResult(raw: unknown): AppealResolveResult {
  const src = isRecord(raw) ? raw : {};
  return {
    id: readStr(src, "id"),
    report_id: readOptStr(src, "report_id"),
    target_type: readStr(src, "target_type"),
    target_id: readStr(src, "target_id"),
    status: readStr(src, "status"),
    resolution_note: readOptStr(src, "resolution_note"),
    reviewer_user_id: readOptStr(src, "reviewer_user_id"),
    resolved_at: readOptStr(src, "resolved_at"),
  };
}
