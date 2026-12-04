import { describe, expect, it } from "vitest";

import { FACTS } from "../config/facts";
import { HOW_TO_BUY } from "./how-to-buy";
import { METAL_PRICES, PRICES_HUB, SPOT_EXPLAINER } from "./prices";
import { SELL_GOLD } from "./sell-gold";
import { VAT_FREE_SILVER } from "./vat-free-silver";

const text = (v: unknown) => JSON.stringify(v);

describe("slice 2 page content", () => {
  const pages = [SELL_GOLD, HOW_TO_BUY, VAT_FREE_SILVER, PRICES_HUB, ...Object.values(METAL_PRICES)];

  it("gives every page a path, a title, a description, an h1 and one action", () => {
    for (const p of pages) {
      expect(p.path).toMatch(/^\/.+\/$/);
      expect(p.seo.title.length).toBeGreaterThan(10);
      expect(p.seo.description.length).toBeGreaterThan(60);
      expect(p.seo.description.length).toBeLessThanOrEqual(170);
      expect(p.h1).not.toBe("");
      expect(p.primaryAction.to).not.toBe("");
    }
  });

  it("uses the owner's facts for payment, order wait and storage", () => {
    expect(text(SELL_GOLD)).toContain(FACTS.sellerPayment.value);
    expect(text(SELL_GOLD)).toContain(FACTS.guaranteedBuyback.value);
    expect(text(HOW_TO_BUY)).toContain(FACTS.orderWait.value);
    expect(text(HOW_TO_BUY)).toContain("2% handling fee");
    expect(text(VAT_FREE_SILVER)).toContain(FACTS.vatFree.silver.value);
  });

  it("never publishes a longer seller payment time, old delivery or cheque wording", () => {
    const all = text(pages);
    expect(all).not.toMatch(/two working days|next business day|7-10 days|cheque|we deliver/i);
  });

  it("keeps Merrion Vaults and predictions off the price pages", () => {
    const priceText = text([PRICES_HUB, ...Object.values(METAL_PRICES), SPOT_EXPLAINER]);
    expect(priceText).not.toMatch(/vault/i);
    expect(priceText).not.toMatch(/forecast|predict|will rise|will fall|should buy/i);
  });

  it("sends each price page to its shop page", () => {
    expect(METAL_PRICES.gold.primaryAction.to).toBe("/buy/gold/");
    expect(METAL_PRICES.silver.primaryAction.to).toBe("/buy/silver/");
    expect(PRICES_HUB.primaryAction.to).toBe("/buy/");
  });
});
