import { describe, expect, it } from "vitest";

import { buildMailto, EMPTY_ENQUIRY, enquiryBody, validateEnquiry, type EnquiryValues } from "./mailto";

const valid: EnquiryValues = { name: "Áine Murphy", email: "aine@example.com", branch: "Cork", subject: "Gold & silver: a question", message: "Hello,\nDo you have 1 oz bars?", consent: true };

describe("validateEnquiry", () => {
  it("accepts a complete enquiry", () => {
    expect(validateEnquiry(valid)).toEqual({});
  });
  it("reports every missing field", () => {
    expect(Object.keys(validateEnquiry(EMPTY_ENQUIRY)).sort()).toEqual(["consent", "email", "message", "name", "subject"]);
  });
  it("treats blank spaces as missing and does not require a branch", () => {
    const errors = validateEnquiry({ ...valid, name: "   ", branch: "" });
    expect(Object.keys(errors)).toEqual(["name"]);
  });
  it("rejects an email that is not shaped like one", () => {
    expect(validateEnquiry({ ...valid, email: "aine@" }).email).toMatch(/valid/);
    expect(validateEnquiry({ ...valid, email: "aine example.com" }).email).toMatch(/valid/);
  });
});

describe("enquiryBody", () => {
  it("puts the message first, then the sender and the branch", () => {
    expect(enquiryBody(valid)).toBe("Hello,\nDo you have 1 oz bars?\r\n\r\nName: Áine Murphy\r\nEmail: aine@example.com\r\nPreferred branch: Cork");
  });
  it("leaves out the branch when none is chosen", () => {
    expect(enquiryBody({ ...valid, branch: "" })).not.toContain("Preferred branch");
  });
});

describe("buildMailto", () => {
  const url = buildMailto(valid);
  it("goes to the company address", () => {
    expect(url.startsWith("mailto:info@merriongold.ie?")).toBe(true);
  });
  it("encodes the subject and the body so symbols and accents survive", () => {
    const params = new URLSearchParams(url.slice(url.indexOf("?") + 1));
    expect(params.get("subject")).toBe("Gold & silver: a question");
    expect(params.get("body")).toBe(enquiryBody(valid));
  });
  it("never leaves a raw space, ampersand or line break in the link", () => {
    expect(url).not.toMatch(/[ \r\n]/);
    expect(url.split("&")).toHaveLength(2);
  });
  it("can address another recipient", () => {
    expect(buildMailto(valid, "a@b.ie").startsWith("mailto:a@b.ie?")).toBe(true);
  });
});
