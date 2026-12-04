import { describe, expect, it } from "vitest";

import { bankText, collectionIcs } from "./calendar";

describe("collectionIcs", () => {
  it("is an all-day event on the collection date with escaped text", () => {
    const ics = collectionIcs({ reference: "MG-1", date: new Date("2026-12-03T12:00:00Z"), title: "Collect order MG-1", location: "Dublin, Burlington Road", now: new Date("2026-12-02T10:00:00Z") });
    expect(ics).toContain("DTSTART;VALUE=DATE:20261203");
    expect(ics).toContain("DTEND;VALUE=DATE:20261204");
    expect(ics).toContain("LOCATION:Dublin\\, Burlington Road");
    expect(ics.split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
  });
});

describe("bankText", () => {
  const aib = { bank: "AIB", accountName: "A", iban: "IE00", bic: "B" };
  const boi = { bank: "Bank of Ireland", accountName: "A", iban: "IE11", bic: "C" };
  it("lists one account and the reference", () => {
    expect(bankText([aib], "MG-1")).toBe("Bank: AIB\nAccount name: A\nIBAN: IE00\nBIC: B\n\nReference: MG-1");
  });
  it("lists both accounts and the reference once", () => {
    const text = bankText([aib, boi], "MG-1");
    expect(text).toContain("Bank: AIB");
    expect(text).toContain("Bank: Bank of Ireland");
    expect(text).toContain("IBAN: IE11");
    expect(text.match(/Reference: MG-1/g)).toHaveLength(1);
  });
});
