import type { AppealDecisionType, ModerationActionType } from "./moderationSla";

export interface ModerationTargetPreview {
  readonly target_type: string;
  readonly exists: boolean;
  readonly author_user_id?: string | null;
  readonly sender_user_id?: string | null;
  readonly user_id?: string | null;
  readonly post_id?: string | null;
  readonly snippet?: string | null;
  readonly display_name?: string | null;
  readonly username?: string | null;
  readonly is_hidden?: boolean;
  readonly visibility?: string | null;
  readonly expired?: boolean;
  readonly redacted_for_privacy?: boolean;
  readonly is_active?: boolean;
}

export interface ModerationReportItem {
  readonly id: string;
  readonly target_type: string;
  readonly target_id: string;
  readonly reason: string;
  readonly status: string;
  readonly priority_tier: string;
  readonly sla_due_at: string | null;
  readonly sla_remaining_minutes: number;
  readonly sla_breached: boolean;
  readonly resolution_action: string | null;
  readonly resolution_note: string | null;
  readonly resolved_at: string | null;
  readonly moderator_user_id: string | null;
  readonly target_preview: ModerationTargetPreview;
  readonly created_at: string;
}

export interface ModerationAppealItem {
  readonly id: string;
  readonly report_id: string | null;
  readonly appellant_user_id: string;
  readonly target_type: string;
  readonly target_id: string;
  readonly reason: string;
  readonly status: string;
  readonly sla_due_at: string | null;
  readonly sla_breached: boolean;
  readonly created_at: string;
  readonly resolved_at: string | null;
  readonly resolution_note: string | null;
  readonly sla_remaining_minutes?: number;
  readonly reviewer_user_id?: string | null;
  readonly target_preview?: ModerationTargetPreview;
}

export interface ModerationActionPayload {
  readonly action: ModerationActionType;
  readonly note: string;
}

export interface AppealResolvePayload {
  readonly decision: AppealDecisionType;
  readonly note: string;
}

export interface ModerationReportQuery {
  readonly status?: string;
  readonly priority_tier?: string;
}

export interface ModerationActionResult {
  readonly report_id: string;
  readonly target_type: string;
  readonly target_id: string;
  readonly status: string;
  readonly resolution_action: string | null;
  readonly resolution_note: string | null;
  readonly resolved_at: string | null;
}

export interface AppealResolveResult {
  readonly id: string;
  readonly report_id: string | null;
  readonly target_type: string;
  readonly target_id: string;
  readonly status: string;
  readonly resolution_note: string | null;
  readonly reviewer_user_id: string | null;
  readonly resolved_at: string | null;
}
