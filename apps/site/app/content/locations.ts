import { FACTS, type BranchFact } from "../config/facts";
import type { BranchPageContent, HubPageContent, PageAction } from "./types";

const phone = FACTS.phone.value;
const callAction: PageAction = { label: `Call ${phone.display}`, to: `tel:${phone.tel}`, external: true };

const SECURITY = "Safe deposit boxes are on site, protected by 24-hour CCTV and biometric security.";
const WHAT_YOU_CAN_DO = "Buy, sell or collect gold and silver here, with photo ID.";

// Rewritten from the merriongold.ie /locations/ pages (2026-12-04). Hours are the same at every branch: they are
// published once, for the Dublin office, and not per branch (FACTS.hours).
const BRANCH_TEXT: Record<string, { h1: string; seoDescription: string; extra: string }> = {
  "dublin-burlington-road": {
    h1: "Merrion Gold, Burlington Road, Dublin",
    extra: "Our head office, open since 2013 and in a purpose-built facility since 2019.",
    seoDescription: "Buy, sell and collect gold and silver at Merrion Gold, Burlington Road, Dublin 4. Address, phone, WhatsApp and opening hours.",
  },
  "dublin-blanchardstown": {
    h1: "Merrion Gold, Blanchardstown, Dublin",
    extra: "Serving west Dublin and the surrounding counties.",
    seoDescription: "Buy, sell and collect gold and silver at Merrion Gold, Blanchardstown, Dublin 15. Address, phone, WhatsApp and opening hours.",
  },
  cork: {
    h1: "Merrion Gold, Cork",
    extra: "Serving Munster and the south of Ireland.",
    seoDescription: "Buy, sell and collect gold and silver at Merrion Gold, Fota Retail Park, Cork. Address, phone, WhatsApp and opening hours.",
  },
};

export function branchPage(branch: BranchFact): BranchPageContent {
  const text = BRANCH_TEXT[branch.slug]!;
  return {
    path: branch.path,
    seo: { title: `Merrion Gold ${branch.name}`, description: text.seoDescription },
    h1: text.h1,
    intro: `${text.extra} ${WHAT_YOU_CAN_DO} ${SECURITY}`,
    primaryAction: callAction,
    lastReviewed: "2026-12-04",
    address: branch.address,
    hours: { goldOffice: FACTS.hours.goldOffice.value, vaults: FACTS.hours.vaults.value },
  };
}

export const BRANCH_PAGES: Record<string, BranchPageContent> = Object.fromEntries(FACTS.branches.value.map((b) => [b.slug, branchPage(b)]));

const hours = FACTS.hours.goldOffice.value.rows[0]!;

export const LOCATIONS: HubPageContent = {
  path: "/locations/",
  seo: {
    title: "Our branches in Dublin and Cork",
    description: "Merrion Gold branches at Burlington Road, Blanchardstown and Cork. Every branch holds gold. Addresses, phone and opening hours.",
  },
  h1: "Our branches",
  intro: `Three branches in Dublin and Cork, all holding gold. Gold office hours: ${hours.days.toLowerCase()}, ${hours.time}. The same phone number reaches every branch.`,
  primaryAction: callAction,
  lastReviewed: "2026-12-04",
  cards: FACTS.branches.value.map((b) => ({
    title: b.name,
    text: b.address.slice(0, -1).join(", "),
    to: b.path,
  })),
};
