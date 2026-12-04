// The shape of a page's words. Each page keeps its text in app/content/<page>.ts, typed with PageContent, so the
// copy sits apart from the layout, is reviewed as text, and can be tested. Page templates take these as props.
import type { HoursTable } from "../config/facts";

export interface PageAction {
  label: string;
  to: string;
  /** Opens in the same tab unless it leaves the site. */
  external?: boolean;
}

export interface ContentSection {
  /** Anchor, for links such as /faq/#payment. */
  id?: string;
  /** An h2. */
  heading: string;
  paragraphs?: readonly string[];
  /** A bulleted list after the paragraphs. */
  items?: readonly string[];
}

export interface PageContent {
  /** The route's path with both slashes, for the canonical link. */
  path: string;
  /** The meta title (the brand is added) and description. */
  seo: { title: string; description: string };
  /** The page's only h1. */
  h1: string;
  intro: string;
  /** The page's single primary action. */
  primaryAction: PageAction;
  /** YYYY-MM-DD of the last check against the owner's decisions and the live site. */
  lastReviewed: string;
}

export interface ContentPageContent extends PageContent {
  sections: readonly ContentSection[];
  /** A short panel beside the text, for example the phone number or a notice. */
  aside?: { heading: string; lines: readonly string[] };
}

export interface HubCard {
  title: string;
  text: string;
  to: string;
}

export interface HubPageContent extends PageContent {
  cards: readonly HubCard[];
}

export interface BranchPageContent extends PageContent {
  address: readonly string[];
  hours: { goldOffice: HoursTable; vaults: HoursTable };
}
