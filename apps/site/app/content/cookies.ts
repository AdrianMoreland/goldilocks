import type { LegalPageContent } from "./legal-types";
import { COOKIE_SECTIONS } from "./cookie-text";

// The text is the live merriongold.ie text, unchanged (see cookie-text.ts). Only the page around it is new.
export const COOKIES: LegalPageContent = {
  path: "/cookie-policy/",
  seo: {
    title: "Cookie policy",
    description: "What cookies the Merrion Gold website uses, why we use them, and how to block or delete them in your browser.",
  },
  h1: "Cookie policy",
  intro: "What cookies this website uses, and how to control them.",
  primaryAction: { label: "Contact", to: "/contact/" },
  lastReviewed: "2026-12-04",
  updated: { iso: "2021-09-20", label: "20 September 2021" },
  sections: COOKIE_SECTIONS,
};
