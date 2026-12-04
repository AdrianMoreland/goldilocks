import type { LegalPageContent } from "./legal-types";
import { PRIVACY_SECTIONS } from "./privacy-text";

// The text is the live merriongold.ie text, unchanged (see privacy-text.ts). Only the page around it is new.
export const PRIVACY: LegalPageContent = {
  path: "/privacy-policy/",
  seo: {
    title: "Privacy policy",
    description: "How Merrion Gold collects, uses and protects your personal data, and the rights you have over it.",
  },
  h1: "Privacy policy",
  intro: "How Merrion Gold collects, uses and protects your personal data.",
  primaryAction: { label: "Contact", to: "/contact/" },
  lastReviewed: "2026-12-04",
  updated: { iso: "2021-09-28", label: "28 September 2021" },
  sections: PRIVACY_SECTIONS,
};
