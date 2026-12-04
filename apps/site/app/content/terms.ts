import type { LegalPageContent } from "./legal-types";
import { TERMS_SECTIONS } from "./terms-text";

// The text is the live merriongold.ie text, unchanged (see terms-text.ts). Only the page around it is new.
export const TERMS: LegalPageContent = {
  path: "/terms-and-conditions/",
  seo: {
    title: "Terms and conditions",
    description: "The terms that apply when you use the Merrion Gold website or place an order with Merrion Gold.",
  },
  h1: "Terms and conditions",
  intro: "The terms for using this website and placing orders with Merrion Gold.",
  primaryAction: { label: "Contact", to: "/contact/" },
  lastReviewed: "2026-12-04",
  updated: { iso: "2026-12-04", label: "4 December 2026" },
  sections: TERMS_SECTIONS,
};
