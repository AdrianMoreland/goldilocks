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
  it("lists the details and the reference, one per line", () => {
    expect(bankText({ accountName: "A", iban: "IE00", bic: "B" }, "MG-1")).toBe("Account name: A\nIBAN: IE00\nBIC: B\nReference: MG-1");
  });
});
