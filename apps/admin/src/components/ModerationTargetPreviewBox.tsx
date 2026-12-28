"use client";

import type { ModerationTargetPreview } from "@/lib/api";

export interface ModerationTargetPreviewBoxProps {
  readonly preview: ModerationTargetPreview;
}

function resolveActorSummary(preview: ModerationTargetPreview): string | null {
  const parts: string[] = [];
  if (preview.author_user_id) parts.push(`Author: ${preview.author_user_id}`);
  if (preview.sender_user_id) parts.push(`Sender: ${preview.sender_user_id}`);
  if (preview.user_id) parts.push(`User: ${preview.user_id}`);
  if (preview.post_id) parts.push(`Post: ${preview.post_id}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function ModerationTargetPreviewBox({ preview }: ModerationTargetPreviewBoxProps) {
  const actorSummary = resolveActorSummary(preview);
  const targetLabel = preview.target_type.toUpperCase();

  return (
    <div className="preview-box stack-sm" aria-label={`Masked preview for ${preview.target_type}`}>
      <div className="cluster" style={{ justifyContent: "space-between" }}>
        <span className="field-label" style={{ marginBottom: 0 }}>
          Masked Target Preview ({targetLabel})
        </span>
        <div className="cluster">
          {preview.visibility && <span className="badge">vis: {preview.visibility}</span>}
          {preview.is_hidden && <span className="badge badge-danger">Hidden</span>}
          {preview.expired && <span className="badge">Expired</span>}
          {preview.redacted_for_privacy && (
            <span className="badge badge-warning">DM Privacy Redacted</span>
          )}
          {preview.is_active === false && <span className="badge badge-danger">Suspended</span>}
          {preview.is_active === true && <span className="badge badge-accent">Active</span>}
        </div>
      </div>

      {!preview.exists ? (
        <p className="card-meta" style={{ margin: 0 }}>
          Target content or account no longer exists.
        </p>
      ) : (
        <>
          {preview.target_type === "user" ? (
            <div style={{ fontSize: "0.875rem" }}>
              <strong>{preview.display_name || "VITAL Member"}</strong>
              {preview.username ? (
                <span className="card-meta"> · @{preview.username}</span>
              ) : null}
            </div>
          ) : preview.snippet ? (
            <div style={{ fontSize: "0.875rem", overflowWrap: "anywhere" }}>
              {preview.snippet}
            </div>
          ) : (
            <p className="card-meta" style={{ margin: 0 }}>
              No text snippet available for this {preview.target_type}.
            </p>
          )}

          {actorSummary && <div className="mono-id">{actorSummary}</div>}
        </>
      )}
    </div>
  );
}
