import { describe, expect, it } from "vitest";

import type { BranchHours } from "../config/company";
import { dublinTimeToDate, estimateCollectionDate, formatLongDate, isOpen, nextOpening } from "./dates";

const hours: BranchHours = { days: [1, 2, 3, 4, 5], open: "09:30", close: "17:00" };
const iso = (d: Date) => d.toISOString();

describe("dublinTimeToDate", () => {
  it("handles winter and summer time", () => {
    expect(iso(dublinTimeToDate(2026, 12, 2, 9, 30))).toBe("2026-12-02T09:30:00.000Z");
    expect(iso(dublinTimeToDate(2026, 7, 1, 9, 30))).toBe("2026-07-01T08:30:00.000Z");
  });
});

describe("isOpen", () => {
  it("is open on a weekday inside hours (2 Dec 2026 is a Wednesday)", () => {
    expect(isOpen(new Date("2026-12-02T10:00:00Z"), hours)).toBe(true);
  });
  it("is closed before opening, at closing and after", () => {
    expect(isOpen(new Date("2026-12-02T09:29:00Z"), hours)).toBe(false);
    expect(isOpen(new Date("2026-12-02T17:00:00Z"), hours)).toBe(false);
    expect(isOpen(new Date("2026-12-02T20:00:00Z"), hours)).toBe(false);
  });
  it("is closed all weekend", () => {
    expect(isOpen(new Date("2026-12-05T11:00:00Z"), hours)).toBe(false);
    expect(isOpen(new Date("2026-12-06T11:00:00Z"), hours)).toBe(false);
  });
  it("uses Irish local time in summer", () => {
    // 08:45 UTC is 09:45 in Dublin in July: open. 08:15 UTC is 09:15: closed.
    expect(isOpen(new Date("2026-07-01T08:45:00Z"), hours)).toBe(true);
    expect(isOpen(new Date("2026-07-01T08:15:00Z"), hours)).toBe(false);
  });
});

describe("nextOpening", () => {
  it("is later today when it is before opening", () => {
    expect(iso(nextOpening(new Date("2026-12-02T07:00:00Z"), hours))).toBe("2026-12-02T09:30:00.000Z");
  });
  it("is the next morning after closing", () => {
    expect(iso(nextOpening(new Date("2026-12-02T18:00:00Z"), hours))).toBe("2026-12-03T09:30:00.000Z");
  });
  it("skips the weekend to Monday", () => {
    expect(iso(nextOpening(new Date("2026-12-04T18:00:00Z"), hours))).toBe("2026-12-07T09:30:00.000Z");
    expect(iso(nextOpening(new Date("2026-12-06T12:00:00Z"), hours))).toBe("2026-12-07T09:30:00.000Z");
  });
});

describe("estimateCollectionDate", () => {
  const day = (d: Date) => formatLongDate(d);
  it("adds business days", () => {
    expect(day(estimateCollectionDate(new Date("2026-12-02T10:00:00Z"), 2))).toBe("Friday 4 December 2026");
  });
  it("skips the weekend", () => {
    expect(day(estimateCollectionDate(new Date("2026-12-03T10:00:00Z"), 3))).toBe("Tuesday 8 December 2026");
    expect(day(estimateCollectionDate(new Date("2026-12-04T10:00:00Z"), 1))).toBe("Monday 7 December 2026");
  });
  it("gives a weekend request the same date as the Friday before", () => {
    expect(iso(estimateCollectionDate(new Date("2026-12-05T10:00:00Z"), 2))).toBe(iso(estimateCollectionDate(new Date("2026-12-04T10:00:00Z"), 2)));
  });
  it("counts from the Irish date, not the UTC date", () => {
    // 23:30 UTC on Thursday 2 July is already Friday in Dublin.
    expect(day(estimateCollectionDate(new Date("2026-07-02T23:30:00Z"), 1))).toBe("Monday 6 July 2026");
  });
  it("returns the same day for zero lead days", () => {
    expect(day(estimateCollectionDate(new Date("2026-12-02T10:00:00Z"), 0))).toBe("Wednesday 2 December 2026");
  });
});
