import { describe, expect, it } from "vitest";

import type { FaqGroup } from "../content/faq";
import { countByTopic, searchFaq, splitMatches } from "./faq-search";

const groups: FaqGroup[] = [
  { id: "buying", heading: "Buying", items: [{ id: "pay", question: "How do I pay?", answer: ["Bank transfer or card."] }, { id: "ship", question: "Do you deliver?", answer: ["Collection only."] }] },
  { id: "selling", heading: "Selling", items: [{ id: "paid", question: "When am I paid?", answer: ["By bank transfer."] }] },
];

describe("faq search", () => {
  it("matches every word in the question or answer, optionally within one topic", () => {
    expect(searchFaq(groups, "bank transfer").map((h) => h.item.id)).toEqual(["pay", "paid"]);
    expect(searchFaq(groups, "bank transfer", "selling").map((h) => h.item.id)).toEqual(["paid"]);
    expect(searchFaq(groups, "")).toHaveLength(3);
    expect(searchFaq(groups, "zzz")).toHaveLength(0);
  });
  it("counts matches per topic", () => {
    expect(countByTopic(groups, "bank")).toEqual({ buying: 1, selling: 1 });
  });
  it("splits text so matches can be marked, ignoring case and regex characters", () => {
    expect(splitMatches("Bank transfer (card)", "bank (card)")).toEqual([
      { text: "Bank", match: true },
      { text: " transfer ", match: false },
      { text: "(card)", match: true },
    ]);
    expect(splitMatches("plain", "")).toEqual([{ text: "plain", match: false }]);
  });
});
