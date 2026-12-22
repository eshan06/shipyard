import { describe, expect, it } from "vitest";

import { periodName, utcDays } from "./time";

const at = (iso: string): number => new Date(iso).getTime();

describe("utcDays", () => {
  it("lists every day of a calendar month", () => {
    const days = utcDays(at("2026-12-01T00:00:00Z"), at("2027-01-01T00:00:00Z"));
    expect(days).toHaveLength(31);
  });

  it("keeps the first and last day of a period that starts mid-day", () => {
    const days = utcDays(at("2026-11-23T06:36:00Z"), at("2026-12-22T06:36:00Z"));
    expect(days).toHaveLength(30);
    expect(days[29]).toBe(at("2026-12-22T00:00:00Z"));
  });
});

describe("periodName", () => {
  const now = at("2026-12-22T06:36:00Z");

  it("calls an open billing period this month", () => {
    const period = {
      periodStart: "2026-12-01T00:00:00Z",
      periodEnd: "2027-01-01T00:00:00Z",
    };
    expect(periodName(period, now)).toBe("this month");
  });

  it("names a trailing window by its length", () => {
    const period = {
      periodStart: "2026-11-23T06:36:00Z",
      periodEnd: "2026-12-22T06:36:00Z",
    };
    expect(periodName(period, now)).toBe("in the last 30 days");
  });
});
