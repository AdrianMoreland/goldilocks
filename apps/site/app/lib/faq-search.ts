import type { FaqGroup, FaqItem } from "../content/faq";

export interface FaqHit {
  group: FaqGroup;
  item: FaqItem;
}

/** Every question that contains all the words of the query, in the question or the answer. An empty query matches all. */
export function searchFaq(groups: readonly FaqGroup[], query: string, topic: string | null = null): FaqHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits: FaqHit[] = [];
  for (const group of groups) {
    if (topic && group.id !== topic) continue;
    for (const item of group.items) {
      const haystack = `${item.question} ${item.answer.join(" ")}`.toLowerCase();
      if (words.every((w) => haystack.includes(w))) hits.push({ group, item });
    }
  }
  return hits;
}

/** How many questions match the query in each topic, keyed by topic id (the topic tabs show these counts). */
export function countByTopic(groups: readonly FaqGroup[], query: string): Record<string, number> {
  return Object.fromEntries(groups.map((g) => [g.id, searchFaq(groups, query, g.id).length]));
}

/** Splits text into plain and matching parts, case-insensitively, so the matches can be marked. */
export function splitMatches(text: string, query: string): { text: string; match: boolean }[] {
  const words = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return [{ text, match: false }];
  // Splitting on a capture group puts the matches at the odd positions.
  return text
    .split(new RegExp(`(${words.join("|")})`, "gi"))
    .map((part, i) => ({ text: part, match: i % 2 === 1 }))
    .filter((p) => p.text !== "");
}
