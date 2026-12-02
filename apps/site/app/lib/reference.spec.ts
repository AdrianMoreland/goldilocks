import { describe, expect, it } from "vitest";

import { generateReference, REFERENCE_PATTERN } from "./reference";

describe("generateReference", () => {
  it("has the form MG-YYMMDD-XXXX", () => {
    expect(generateReference(new Date("2026-12-02T10:00:00Z"))).toMatch(REFERENCE_PATTERN);
  });

  it("dates the reference in Irish time, not UTC", () => {
    // 23:30 UTC on 30 June is already 1 July in Dublin (summer time, UTC+1).
    expect(generateReference(new Date("2026-06-30T23:30:00Z"), () => 0)).toBe("MG-260701-AAAA");
    // In winter Dublin equals UTC.
    expect(generateReference(new Date("2026-12-31T23:30:00Z"), () => 0)).toBe("MG-261231-AAAA");
  });

  it("uses the injected randomness for the suffix and avoids look-alike characters", () => {
    const values = [0, 0.5, 0.99, 0.25];
    let i = 0;
    const ref = generateReference(new Date("2026-12-02T10:00:00Z"), () => values[i++] ?? 0);
    expect(ref).toMatch(/^MG-261202-[A-Z2-9]{4}$/);
    for (let n = 0; n < 200; n++) expect(generateReference().slice(10)).not.toMatch(/[01OIL]/);
  });

  it("produces different references", () => {
    expect(new Set(Array.from({ length: 50 }, () => generateReference())).size).toBeGreaterThan(40);
  });
});
