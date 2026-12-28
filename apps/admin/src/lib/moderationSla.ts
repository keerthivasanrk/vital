export const MODERATION_PRIORITY_TIERS = [
  "critical_child_safety",
  "self_harm_ed",
  "urgent_24h",
  "standard_15d",
] as const;

export type ModerationPriorityTier = (typeof MODERATION_PRIORITY_TIERS)[number];

export const MODERATION_TARGET_TYPES = [
  "post",
  "clip",
  "story",
  "comment",
  "message",
  "user",
] as const;

export type ModerationTargetType = (typeof MODERATION_TARGET_TYPES)[number];

export const MODERATION_ACTION_TYPES = [
  "hide_content",
  "warn_user",
  "suspend_user",
  "escalate_csam",
  "dismiss",
] as const;

export type ModerationActionType = (typeof MODERATION_ACTION_TYPES)[number];

export const APPEAL_DECISION_TYPES = ["upheld", "overturned"] as const;

export type AppealDecisionType = (typeof APPEAL_DECISION_TYPES)[number];

const PRIORITY_TIER_RANK: Readonly<Record<string, number>> = {
  critical_child_safety: 0,
  self_harm_ed: 1,
  urgent_24h: 2,
  standard_15d: 3,
};

const PRIORITY_TIER_LABEL: Readonly<Record<string, string>> = {
  critical_child_safety: "Critical · Child Safety (1h)",
  self_harm_ed: "Self-Harm / ED (2h)",
  urgent_24h: "Urgent (24h)",
  standard_15d: "Standard (15d)",
};

const PRIORITY_TIER_BADGE_CLASS: Readonly<Record<string, string>> = {
  critical_child_safety: "badge badge-danger",
  self_harm_ed: "badge badge-warning",
  urgent_24h: "badge badge-warning",
  standard_15d: "badge",
};

export function isActiveModerationStatus(status: string): boolean {
  const normalized = status.trim().toLowerCase();
  return normalized === "open" || normalized === "pending";
}

export function priorityTierSortRank(tier: string): number {
  const key = tier.trim().toLowerCase();
  return PRIORITY_TIER_RANK[key] ?? 4;
}

export function priorityTierBadgeLabel(tier: string): string {
  const key = tier.trim().toLowerCase();
  if (PRIORITY_TIER_LABEL[key]) {
    return PRIORITY_TIER_LABEL[key];
  }
  const readable = key.replace(/[_-]+/g, " ").trim();
  return readable ? readable.replace(/\b\w/g, (ch) => ch.toUpperCase()) : "Standard (15d)";
}

export function priorityTierBadgeClass(tier: string): string {
  const key = tier.trim().toLowerCase();
  return PRIORITY_TIER_BADGE_CLASS[key] ?? "badge";
}

export function formatSlaCountdown(minutes: number, breached: boolean, status: string): string {
  if (!isActiveModerationStatus(status)) {
    return breached ? "Closed · SLA Breached" : "Closed within SLA";
  }
  if (breached) {
    return "SLA Breached";
  }
  const safeMins = Number.isFinite(minutes) ? Math.max(0, Math.floor(minutes)) : 0;
  if (safeMins < 1) {
    return "< 1m left";
  }
  if (safeMins < 60) {
    return `${safeMins}m left`;
  }
  const totalHours = Math.floor(safeMins / 60);
  const remMins = safeMins % 60;
  if (totalHours < 24) {
    return remMins > 0 ? `${totalHours}h ${remMins}m left` : `${totalHours}h left`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}d ${remHours}h left` : `${days}d left`;
}

export function formatUtcTimestamp(iso: string | null): string {
  if (!iso) {
    return "N/A";
  }
  const trimmed = iso.trim();
  if (!trimmed) {
    return "N/A";
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime())
    ? trimmed
    : `${parsed.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export interface SlaSortableItem {
  readonly priority_tier: string;
  readonly sla_breached: boolean;
  readonly sla_remaining_minutes: number;
  readonly status: string;
  readonly created_at: string;
}

export function compareModerationReports(a: SlaSortableItem, b: SlaSortableItem): number {
  const aOpen = isActiveModerationStatus(a.status) ? 0 : 1;
  const bOpen = isActiveModerationStatus(b.status) ? 0 : 1;
  if (aOpen !== bOpen) {
    return aOpen - bOpen;
  }
  const aCritical = a.priority_tier.trim().toLowerCase() === "critical_child_safety" ? 0 : 1;
  const bCritical = b.priority_tier.trim().toLowerCase() === "critical_child_safety" ? 0 : 1;
  if (aCritical !== bCritical) {
    return aCritical - bCritical;
  }
  const aBreached = a.sla_breached ? 0 : 1;
  const bBreached = b.sla_breached ? 0 : 1;
  if (aBreached !== bBreached) {
    return aBreached - bBreached;
  }
  const rankDiff = priorityTierSortRank(a.priority_tier) - priorityTierSortRank(b.priority_tier);
  if (rankDiff !== 0) {
    return rankDiff;
  }
  const aMins = Number.isFinite(a.sla_remaining_minutes) ? a.sla_remaining_minutes : Number.MAX_SAFE_INTEGER;
  const bMins = Number.isFinite(b.sla_remaining_minutes) ? b.sla_remaining_minutes : Number.MAX_SAFE_INTEGER;
  if (aMins !== bMins) {
    return aMins - bMins;
  }
  return a.created_at.localeCompare(b.created_at);
}

export function sortModerationReports<T extends SlaSortableItem>(reports: readonly T[]): readonly T[] {
  return [...reports].sort(compareModerationReports);
}

export type PriorityFilter = "all" | ModerationPriorityTier | "breached";
export type ReportStatusFilter = "all" | "open" | "resolved" | "dismissed";
export type AppealStatusFilter = "all" | "pending" | "upheld" | "overturned";

export interface FilterableAppeal {
  readonly status: string;
  readonly sla_breached: boolean;
  readonly sla_remaining_minutes?: number;
  readonly created_at: string;
}

export function matchesReportStatus(status: string, filter: ReportStatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "resolved") return status === "resolved" || status === "resolved_hidden";
  return status === filter;
}

export function matchesReportPriority(
  report: Pick<SlaSortableItem, "priority_tier" | "sla_breached">,
  filter: PriorityFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "breached") return report.sla_breached;
  return report.priority_tier === filter;
}

export function filterAndSortReports<T extends SlaSortableItem>(
  reports: readonly T[],
  statusFilter: ReportStatusFilter,
  priorityFilter: PriorityFilter
): readonly T[] {
  return sortModerationReports(
    reports.filter(
      (rep) => matchesReportStatus(rep.status, statusFilter) && matchesReportPriority(rep, priorityFilter)
    )
  );
}

export function filterAndSortAppeals<T extends FilterableAppeal>(
  appeals: readonly T[],
  statusFilter: AppealStatusFilter
): readonly T[] {
  const filtered = appeals.filter((appeal) =>
    statusFilter === "all" ? true : appeal.status === statusFilter
  );
  return [...filtered].sort((a, b) =>
    compareModerationReports(
      {
        priority_tier: "standard_15d",
        sla_breached: a.sla_breached,
        sla_remaining_minutes: a.sla_remaining_minutes ?? 0,
        status: a.status,
        created_at: a.created_at,
      },
      {
        priority_tier: "standard_15d",
        sla_breached: b.sla_breached,
        sla_remaining_minutes: b.sla_remaining_minutes ?? 0,
        status: b.status,
        created_at: b.created_at,
      }
    )
  );
}
