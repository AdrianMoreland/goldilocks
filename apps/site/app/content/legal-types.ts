import type { PageContent } from "./types";

/** One block of legal text. The wording is the live wording; only the structure is added. */
export type LegalBlock =
  | { kind: "p"; text: string }
  | { kind: "ul"; items: readonly string[] }
  /** An address or other short lines that belong together. */
  | { kind: "lines"; lines: readonly string[] }
  /** A short run-in label inside a section, such as a cookie type. */
  | { kind: "label"; text: string };

export interface LegalSection {
  /** Anchor for the table of contents. */
  id: string;
  /** Null for the opening text that comes before the first heading. */
  heading: string | null;
  /** The clause number in the terms, when the live text numbers its sections. */
  number?: number;
  blocks: readonly LegalBlock[];
}

export interface LegalPageContent extends PageContent {
  /** The date the live page was last changed, from its page data (the live pages show no date). */
  updated: { iso: string; label: string };
  sections: readonly LegalSection[];
}
