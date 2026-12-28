import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseAppealResolveResult,
  parseModerationActionResult,
  parseModerationAppeals,
  parseModerationReports,
} from "../apiParsersModeration";

describe("apiParsersModeration", () => {
  it("parses all 15 ModerationReportItem fields across all 6 target preview shapes", () => {
    const rawReports: readonly unknown[] = [
      {
        id: "rep-post",
        target_type: "post",
        target_id: "post-1",
        reason: "Harassment",
        status: "open",
        priority_tier: "urgent_24h",
        sla_due_at: "2026-12-28T10:00:00Z",
        sla_remaining_minutes: 120,
        sla_breached: false,
        resolution_action: null,
        resolution_note: null,
        resolved_at: null,
        moderator_user_id: null,
        target_preview: {
          target_type: "post",
          exists: true,
          author_user_id: "u-1",
          snippet: "Ping [redacted-email]",
          is_hidden: false,
          visibility: "public",
        },
        created_at: "2026-12-27T10:00:00Z",
      },
      {
        id: "rep-msg",
        target_type: "message",
        target_id: "msg-1",
        reason: "Unsolicited DM",
        status: "resolved",
        priority_tier: "standard_15d",
        sla_due_at: "2027-01-11T10:00:00Z",
        sla_remaining_minutes: 0,
        sla_breached: false,
        resolution_action: "hide_content",
        resolution_note: "Removed spam DM",
        resolved_at: "2026-12-27T12:00:00Z",
        moderator_user_id: "mod-9",
        target_preview: {
          target_type: "message",
          exists: true,
          sender_user_id: "u-2",
          snippet: "DM [redacted-phone]",
          redacted_for_privacy: true,
        },
        created_at: "2026-12-27T09:00:00Z",
      },
      {
        id: "rep-user",
        target_type: "user",
        target_id: "u-3",
        reason: "Impersonation",
        status: "open",
        priority_tier: "urgent_24h",
        sla_due_at: "2026-12-28T09:00:00Z",
        sla_remaining_minutes: -5,
        sla_breached: true,
        target_preview: { target_type: "user", exists: true, user_id: "u-3", display_name: "AuthorOne", username: "author1", is_active: true },
        created_at: "2026-12-27T08:00:00Z",
      },
      {
        id: "rep-story",
        target_type: "story",
        target_id: "st-1",
        reason: "Expired check",
        status: "open",
        target_preview: { target_type: "story", exists: true, author_user_id: "u-4", snippet: "Story snippet", visibility: "friends", expired: true },
        created_at: "2026-12-27T07:00:00Z",
      },
      {
        id: "rep-comment",
        target_type: "comment",
        target_id: "cm-1",
        reason: "Abuse",
        status: "open",
        target_preview: { target_type: "comment", exists: true, author_user_id: "u-5", post_id: "post-1", snippet: "Comment text" },
        created_at: "2026-12-27T06:00:00Z",
      },
      { id: "rep-clip-missing", target_type: "clip", target_id: "cl-404", reason: "Deleted clip", status: "open", created_at: "2026-12-27T05:00:00Z" },
      null,
      { id: "   ", target_type: "post" },
    ];

    const parsed = parseModerationReports(rawReports);
    assert.equal(parsed.length, 6);
    assert.deepEqual(parsed[0], {
      id: "rep-post",
      target_type: "post",
      target_id: "post-1",
      reason: "Harassment",
      status: "open",
      priority_tier: "urgent_24h",
      sla_due_at: "2026-12-28T10:00:00Z",
      sla_remaining_minutes: 120,
      sla_breached: false,
      resolution_action: null,
      resolution_note: null,
      resolved_at: null,
      moderator_user_id: null,
      target_preview: { target_type: "post", exists: true, author_user_id: "u-1", snippet: "Ping [redacted-email]", is_hidden: false, visibility: "public" },
      created_at: "2026-12-27T10:00:00Z",
    });

    assert.equal(parsed[1]?.resolution_action, "hide_content");
    assert.equal(parsed[1]?.target_preview.redacted_for_privacy, true);
    assert.equal(parsed[2]?.sla_remaining_minutes, 0);
    assert.equal(parsed[2]?.target_preview.display_name, "AuthorOne");
    assert.equal(parsed[3]?.priority_tier, "standard_15d");
    assert.equal(parsed[3]?.target_preview.expired, true);
    assert.equal(parsed[4]?.target_preview.post_id, "post-1");
    assert.deepEqual(parsed[5]?.target_preview, { target_type: "clip", exists: false });
  });

  it("parses ModerationAppealItem from both { items } envelopes and arrays safely", () => {
    const envelope = {
      items: [
        {
          id: "app-1",
          report_id: "rep-post",
          appellant_user_id: "u-1",
          target_type: "post",
          target_id: "post-1",
          reason: "Valid workout post",
          status: "pending",
          sla_due_at: "2027-01-11T10:00:00Z",
          sla_breached: false,
          created_at: "2026-12-27T10:00:00Z",
          resolved_at: null,
          resolution_note: null,
        },
        {
          id: "app-2",
          report_id: null,
          appellant_user_id: "u-2",
          target_type: "user",
          target_id: "u-2",
          reason: "Account restored",
          status: "overturned",
          sla_due_at: "2027-01-10T10:00:00Z",
          sla_breached: true,
          sla_remaining_minutes: 0,
          reviewer_user_id: "adm-1",
          target_preview: { target_type: "user", exists: true, display_name: "Member", is_active: true },
          created_at: "2026-12-26T10:00:00Z",
          resolved_at: "2026-12-27T12:00:00Z",
          resolution_note: "False positive",
        },
        { id: "" },
        "bad-entry",
      ],
    };

    const parsed = parseModerationAppeals(envelope);
    assert.equal(parsed.length, 2);
    assert.deepEqual(parsed[0], {
      id: "app-1",
      report_id: "rep-post",
      appellant_user_id: "u-1",
      target_type: "post",
      target_id: "post-1",
      reason: "Valid workout post",
      status: "pending",
      sla_due_at: "2027-01-11T10:00:00Z",
      sla_breached: false,
      created_at: "2026-12-27T10:00:00Z",
      resolved_at: null,
      resolution_note: null,
    });
    assert.equal(parsed[1]?.reviewer_user_id, "adm-1");
    assert.equal(parsed[1]?.sla_remaining_minutes, 0);
    assert.equal(parsed[1]?.target_preview?.is_active, true);
    assert.deepEqual(parseModerationAppeals({}), []);
    assert.deepEqual(parseModerationReports("not-an-array"), []);
  });

  it("parses moderation action and appeal resolution responses safely", () => {
    const actionRes = parseModerationActionResult({
      report_id: "rep-1", target_type: "story", target_id: "st-1", status: "resolved",
      resolution_action: "hide_content", resolution_note: "Hidden story", resolved_at: "2026-12-27T12:00:00Z",
    });
    assert.equal(actionRes.status, "resolved");
    assert.equal(actionRes.resolution_action, "hide_content");

    const appealRes = parseAppealResolveResult({
      id: "app-1", report_id: "rep-1", target_type: "post", target_id: "post-1", status: "overturned",
      resolution_note: "Restored", reviewer_user_id: "adm-1", resolved_at: "2026-12-27T12:30:00Z",
    });
    assert.equal(appealRes.status, "overturned");
    assert.equal(appealRes.reviewer_user_id, "adm-1");
  });
});
