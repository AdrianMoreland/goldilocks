import { describe, expect, it } from "vitest";

import { COMPANY } from "./company";
import { allFacts, FACTS, mapUrl } from "./facts";

describe("FACTS", () => {
  it("gives every fact a value, a review date and a source", () => {
    const facts = allFacts();
    expect(facts.length).toBeGreaterThan(10);
    for (const f of facts) {
      expect(f.value).toBeTruthy();
      expect(f.lastReviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(f.source.length).toBeGreaterThan(3);
    }
  });
  it("writes the phone numbers in the +353 style", () => {
    expect(FACTS.phone.value.display).toBe("+353 1 254 7901");
    expect(FACTS.phone.value.tel).toBe("+35312547901");
    expect(FACTS.whatsapp.value.display).toMatch(/^\+353 \d{2} \d{3} \d{4}$/);
  });
  it("states the owner decisions", () => {
    expect(FACTS.paymentWhenBuying.value).toEqual(["Bank transfer", "Card", "Cash"]);
    expect(FACTS.sellerPayment.value).toContain("10 working days");
    expect(FACTS.sellerPayment.value).toContain("same day");
    expect(FACTS.sellerPayment.value).not.toContain("15");
    expect(FACTS.guaranteedBuyback.value).toMatch(/guarantee to buy back/);
    expect(FACTS.vatFree.silver.value).toMatch(/1% a year/);
    expect(FACTS.hours.goldOffice.value.label).toBe("Gold office");
    expect(FACTS.hours.vaults.value.label).toBe("Merrion Vaults");
    expect(FACTS.hours.vaults.value.rows.map((r) => r.days)).toEqual(["Monday to Friday", "Saturday and Sunday"]);
    expect(FACTS.hours.vaults.value.rows[0]!.time).toBe(FACTS.hours.goldOffice.value.rows[0]!.time);
    expect(FACTS.priceNotice.value).toMatch(/not locked until funds are received/);
  });
  it("lists the three branches, all holding gold, and no UK or Spain branch", () => {
    const branches = FACTS.branches.value;
    expect(branches.map((b) => b.slug)).toEqual(["dublin-burlington-road", "dublin-blanchardstown", "cork"]);
    expect(branches.every((b) => b.holdsGold)).toBe(true);
    expect(branches.every((b) => b.path === `/locations/${b.slug}/`)).toBe(true);
  });
  it("keeps the company details in step with company.ts", () => {
    expect(FACTS.company.value.companyNumber).toBe(COMPANY.companyNumber);
    expect(FACTS.company.value.lei).toBe(COMPANY.lei);
  });
  it("leaves out unconfirmed claims", () => {
    const text = JSON.stringify(FACTS).toLowerCase();
    for (const banned of ["largest", "15 facilities", "cheque", "leading", "only purpose"]) expect(text).not.toContain(banned);
  });
  it("states the order wait", () => {
    expect(FACTS.orderWait.value).toMatch(/immediately/);
    expect(FACTS.orderWait.value).toMatch(/up to 4 weeks/);
  });
  it("says collection only", () => {
    expect(FACTS.delivery.value).toMatch(/Collection only/);
  });
  it("builds an encoded map link", () => {
    expect(mapUrl(["Fota Retail Park", "Co. Cork"])).toContain("query=Merrion%20Gold%2C%20Fota%20Retail%20Park%2C%20Co.%20Cork");
  });
});
