// The 50 newest posts of merriongold.ie, imported by scripts/import-news.mjs (bodies are sanitised HTML).
import type { PageAction } from "../types";
import posts from "./posts.json";
import summaries from "./summaries.json";

export interface NewsHero {
  src: string;
  width: number;
  height: number;
  alt: string;
}

export interface NewsSummary {
  slug: string;
  /** The post's path with both slashes, exactly as on merriongold.ie. */
  path: string;
  title: string;
  /** ISO 8601 (UTC). */
  date: string;
  excerpt: string;
  hero: NewsHero | null;
  /** Weekly market commentary, shown with a note that it is historical and not advice. */
  marketUpdate: boolean;
}

export interface NewsPost extends NewsSummary {
  /** Sanitised at import time: headings, paragraphs, lists, links and images only. */
  body: string;
}

export const NEWS_POSTS = posts as NewsPost[];
export const NEWS_SUMMARIES = summaries as NewsSummary[];

export const NEWS_ACTION: PageAction = { label: "Shop now", to: "/buy/" };

export const NEWS_INDEX = {
  path: "/news/",
  seo: {
    title: "Gold and silver news and market commentary",
    description: "The 50 latest posts from Merrion Gold: weekly gold and silver market commentary, coin reviews and guides, newest first.",
  },
  h1: "News",
  intro: "Weekly gold and silver market commentary, coin reviews and guides from the Merrion Gold team, newest first.",
  primaryAction: NEWS_ACTION,
} as const;

export const HISTORICAL_NOTE =
  "This post is historical market commentary, published on the date shown. It is not financial advice and does not predict future prices. Prices and conditions have changed since.";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "16 August 2024". Uses the UTC date so the output is the same at build time and in the browser. */
export function formatPostDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m! - 1]} ${y}`;
}

/** "August 2024". */
export function monthLabel(iso: string): string {
  const [y, m] = iso.slice(0, 7).split("-").map(Number);
  return `${MONTHS[m! - 1]} ${y}`;
}

export interface MonthGroup {
  /** "2024-08". */
  key: string;
  label: string;
  posts: NewsSummary[];
}

/** Groups posts (already newest first) by month, keeping the order. */
export function groupByMonth(list: readonly NewsSummary[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  for (const post of list) {
    const key = post.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.posts.push(post);
    else groups.push({ key, label: monthLabel(post.date), posts: [post] });
  }
  return groups;
}

export function postForPath(pathname: string): NewsPost | undefined {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return NEWS_POSTS.find((p) => p.path === path);
}

/** The post before this one in time (older) and after it (newer); the list is newest first. */
export function neighbours(slug: string, list: readonly NewsSummary[] = NEWS_SUMMARIES): { newer: NewsSummary | null; older: NewsSummary | null } {
  const i = list.findIndex((p) => p.slug === slug);
  if (i < 0) return { newer: null, older: null };
  return { newer: list[i - 1] ?? null, older: list[i + 1] ?? null };
}

/** A meta description for a post: its excerpt, trimmed to about 155 characters. */
export function postDescription(post: NewsSummary): string {
  const text = post.excerpt.replace(/…$/, "");
  return text.length <= 155 ? text : `${text.slice(0, 154).replace(/\s+\S*$/, "")}…`;
}
