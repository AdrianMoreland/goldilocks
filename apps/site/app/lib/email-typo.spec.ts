import { describe, expect, it } from "vitest";

import { suggestEmailFix } from "./email-typo";

describe("suggestEmailFix", () => {
  it("offers the right domain for a known slip", () => {
    expect(suggestEmailFix("ann@gmial.com")).toBe("ann@gmail.com");
    expect(suggestEmailFix(" Ann@Hotmail.con ")).toBe("Ann@hotmail.com");
  });
  it("stays quiet for good and unknown addresses", () => {
    expect(suggestEmailFix("ann@gmail.com")).toBeNull();
    expect(suggestEmailFix("ann@company.ie")).toBeNull();
    expect(suggestEmailFix("nonsense")).toBeNull();
  });
});
