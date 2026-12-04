import { describe, expect, it } from "vitest";

import { newsletterMailto, validateNewsletter } from "./mailto";

describe("newsletter sign-up", () => {
  it("asks for name, a valid email and consent", () => {
    expect(validateNewsletter({ name: "", email: "x", consent: false })).toEqual({
      name: "Enter your name.",
      email: "Enter a valid email address.",
      consent: "Please tick the box to sign up.",
    });
    expect(validateNewsletter({ name: "Ann", email: "ann@example.ie", consent: true })).toEqual({});
  });

  it("builds an email to the company with the subject and details", () => {
    const href = newsletterMailto({ name: " Ann ", email: "ann@example.ie", consent: true }, "info@merriongold.ie");
    expect(href.startsWith("mailto:info@merriongold.ie?subject=Newsletter%20sign-up&body=")).toBe(true);
    expect(decodeURIComponent(href.split("body=")[1]!)).toContain("Name: Ann\r\nEmail: ann@example.ie");
  });
});
