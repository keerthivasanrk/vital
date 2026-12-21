import { formatLocalDate, formatLocalTime, parseUtcIso } from "@/src/lib/timezone";

describe("timezone utilities", () => {
  it("normalizes naive UTC ISO and SQLite timestamps to UTC Z", () => {
    const fromIso = parseUtcIso("2026-06-15T08:30:00");
    expect(fromIso.toISOString()).toBe("2026-06-15T08:30:00.000Z");

    const fromSqlite = parseUtcIso("2026-06-15 08:30:00");
    expect(fromSqlite.toISOString()).toBe("2026-06-15T08:30:00.000Z");

    const fromOffset = parseUtcIso("2026-06-15T14:00:00+05:30");
    expect(fromOffset.toISOString()).toBe("2026-06-15T08:30:00.000Z");

    const fromDateOnly = parseUtcIso("2026-06-15");
    expect(fromDateOnly.toISOString()).toBe("2026-06-15T00:00:00.000Z");

    expect(Number.isNaN(parseUtcIso("invalid-date").getTime())).toBe(true);
  });

  it("formats local time accurately in UTC, IST, and DST-observing zones", () => {
    expect(formatLocalTime("2026-06-15T08:30:00", { timeZone: "UTC", locale: "en-GB" })).toBe(
      "08:30"
    );
    expect(
      formatLocalTime("2026-06-15T08:30:00", { timeZone: "Asia/Kolkata", locale: "en-GB" })
    ).toBe("14:00");
    // Summer EDT (UTC-4) vs Winter EST (UTC-5)
    expect(
      formatLocalTime("2026-06-15T08:30:00", { timeZone: "America/New_York", locale: "en-GB" })
    ).toBe("04:30");
    expect(
      formatLocalTime("2026-01-15T08:30:00", { timeZone: "America/New_York", locale: "en-GB" })
    ).toBe("03:30");
    expect(formatLocalTime("", { timeZone: "UTC", locale: "en-GB" })).toBe("--");
  });

  it("keeps date-only calendar strings stable across negative timezone offsets", () => {
    expect(
      formatLocalDate("2026-06-15", { timeZone: "America/Los_Angeles", locale: "en-US" })
    ).toBe("Jun 15, 2026");
  });
});
