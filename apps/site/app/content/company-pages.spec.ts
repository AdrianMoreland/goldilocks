import { describe, expect, it } from "vitest";

import { FACTS } from "../config/facts";
import { ABOUT } from "./about";
import { CONTACT } from "./contact";
import { COOKIES } from "./cookies";
import { FAQ, FAQ_QUESTION_COUNT } from "./faq";
import type { LegalPageContent } from "./legal-types";
import { BRANCH_PAGES, LOCATIONS } from "./locations";
import { PRESS, PRESS_PAGE, pressLinkLabel } from "./press";
import { PRIVACY } from "./privacy";
import { STORAGE } from "./storage";
import { TERMS } from "./terms";
import type { ContentPageContent, PageContent } from "./types";

const legal: LegalPageContent[] = [TERMS, PRIVACY, COOKIES];
const all: PageContent[] = [ABOUT, PRESS_PAGE, LOCATIONS, ...Object.values(BRANCH_PAGES), STORAGE, CONTACT, FAQ, ...legal];
const text = (v: unknown) => JSON.stringify(v);

describe("every company page", () => {
  it("has a title, a description, one h1 and one primary action", () => {
    for (const page of all) {
      expect(page.seo.title.length, page.path).toBeGreaterThan(5);
      expect(page.seo.description.length, page.path).toBeGreaterThanOrEqual(70);
      expect(page.seo.description.length, page.path).toBeLessThanOrEqual(200);
      expect(page.h1.length, page.path).toBeGreaterThan(3);
      expect(page.primaryAction.label, page.path).toBeTruthy();
    }
  });
  it("has its own path", () => {
    const paths = all.map((p) => p.path);
    expect(new Set(paths).size).toBe(paths.length);
    paths.forEach((p) => expect(p).toMatch(/^\/[a-z0-9/-]+\/$/));
  });
  it("never states a UK or Spain branch or a price prediction", () => {
    for (const page of all) expect(text(page), page.path).not.toMatch(/Spain|Scotland|Madrid|should buy|will rise|will fall/);
  });
});

describe("Merrion Vaults mentions", () => {
  const mentions = (v: unknown) => (text(v).match(/Merrion Vaults/g) ?? []).length;
  it("stay off pages where they do not belong", () => {
    for (const page of [ABOUT, PRESS_PAGE, LOCATIONS, CONTACT, ...legal]) expect(mentions(page), page.path).toBe(0);
    expect(mentions(PRESS)).toBe(0);
  });
  it("appear at most once in the FAQ and branch copy", () => {
    expect(mentions(FAQ)).toBe(1);
    for (const page of Object.values(BRANCH_PAGES)) expect(mentions({ ...page, hours: undefined }), page.path).toBe(0);
  });
  it("is the primary action of the storage page", () => {
    expect(STORAGE.primaryAction).toMatchObject({ label: "Go to Merrion Vaults", to: FACTS.vaultsUrl.value, external: true });
  });
});

describe("branch pages", () => {
  it("covers each branch in the facts, with its address and shared hours", () => {
    expect(Object.keys(BRANCH_PAGES).sort()).toEqual(FACTS.branches.value.map((b) => b.slug).sort());
    for (const b of FACTS.branches.value) {
      expect(BRANCH_PAGES[b.slug]!.address).toEqual(b.address);
      expect(BRANCH_PAGES[b.slug]!.path).toBe(b.path);
      expect(BRANCH_PAGES[b.slug]!.hours.vaults).toEqual(FACTS.hours.vaults.value);
    }
  });
  it("calls the shared number", () => {
    for (const page of [LOCATIONS, ...Object.values(BRANCH_PAGES)]) expect(page.primaryAction.to).toBe(`tel:${FACTS.phone.value.tel}`);
  });
  it("links the hub to every branch", () => {
    expect(LOCATIONS.cards.map((c) => c.to)).toEqual(FACTS.branches.value.map((b) => b.path));
  });
});

describe("FAQ", () => {
  it("keeps the 14 questions of the live page, grouped by topic", () => {
    expect(FAQ_QUESTION_COUNT).toBe(14);
    expect(FAQ.groups.map((g) => g.id)).toEqual(["buying", "selling", "storage", "prices", "company"]);
  });
  it("has unique anchors", () => {
    const ids = FAQ.groups.flatMap((g) => [g.id, ...g.items.map((i) => i.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("answers to the owner decisions", () => {
    const all = text(FAQ);
    expect(all).not.toMatch(/cheque|1-2 weeks|next business day/i);
    expect(all).toContain(FACTS.delivery.value);
    expect(all).toContain(FACTS.orderWait.value);
    expect(all).toContain(FACTS.sellerPayment.value);
    expect(all).toContain(FACTS.guaranteedBuyback.value);
    expect(all).toContain("Bank transfer, Card, Cash");
  });
});

describe("press page", () => {
  it("links each article once", () => {
    const hrefs = PRESS.flatMap((e) => e.links.map((l) => l.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    hrefs.forEach((h) => expect(h).toMatch(/^https:\/\//));
  });
  it("labels links without inventing headlines", () => {
    expect(pressLinkLabel(PRESS[0]!, 1)).toBe("Article 2");
    expect(pressLinkLabel(PRESS.find((e) => e.publisher === "RTÉ News")!, 0)).toBe("Article, 2018");
    expect(pressLinkLabel(PRESS.find((e) => e.publisher === "Newstalk")!, 0)).toBe("Podcast");
  });
});

describe("legal pages", () => {
  it("add structure and keep the text", () => {
    for (const page of legal) {
      expect(page.updated.iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(page.sections.filter((s) => s.heading).length).toBeGreaterThan(5);
      const ids = page.sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(TERMS.sections.filter((s) => s.number).map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  it("carry the owner corrections and none of the old slips", () => {
    const body = text(legal.map((p) => p.sections));
    for (const banned of ["517131", "cheque", "bank draft", "3-5 working days", "merriongold.com"]) expect(body.toLowerCase(), banned).not.toContain(banned.toLowerCase());
    expect(text(TERMS)).toContain(`registered number ${FACTS.company.value.companyNumber}`);
    expect(text(TERMS)).toContain(FACTS.orderWait.value);
    expect(text(TERMS)).toContain("bank transfer, card or cash");
    expect(text(PRIVACY)).toContain(FACTS.email.value);
  });
  it("are dated 4 December 2026 where they changed", () => {
    expect(TERMS.updated.iso).toBe("2026-12-04");
    expect(PRIVACY.updated.iso).toBe("2026-12-04");
  });
});

describe("pages with text sections", () => {
  it("have headings and ids that can be linked", () => {
    for (const page of [ABOUT, STORAGE] as ContentPageContent[]) {
      expect(page.sections.length).toBeGreaterThan(2);
      page.sections.forEach((s) => expect(s.id).toMatch(/^[a-z-]+$/));
    }
  });
  it("shows the company details from the facts", () => {
    expect(text(ABOUT)).toContain(FACTS.company.value.companyNumber);
    expect(text(ABOUT)).toContain(FACTS.company.value.lei);
  });
});
