import { useId, useMemo, useState } from "react";
import { Link } from "react-router";
import { Input } from "@goldilocks/ui/input";

import type { FaqGroup } from "../../content/faq";
import { countByTopic, searchFaq, splitMatches } from "../../lib/faq-search";

function Marked({ text, query }: { text: string; query: string }) {
  return (
    <>
      {splitMatches(text, query).map((part, i) =>
        part.match ? (
          <mark key={i} className="bg-gold-soft text-foreground rounded-sm px-0.5">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

/** Copies a link to one question; says so for a moment. Falls back quietly when the clipboard is blocked. */
function CopyLink({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    const url = `${window.location.origin}${window.location.pathname}#${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.hash = id;
    }
  };
  return (
    <button type="button" onClick={onClick} className="text-muted-foreground hover:text-gold-text focus-visible:ring-ring/50 inline-flex min-h-11 items-center gap-1.5 text-xs font-medium focus-visible:ring-[3px] focus-visible:outline-hidden">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
      </svg>
      {copied ? "Link copied" : "Copy link"}
      <span className="sr-only"> to this question</span>
    </button>
  );
}

/**
 * Searchable FAQ (devl faq pattern): a search box, topic tabs that show how many questions match, matches marked
 * in the text, and a copy-link button per question. Every question keeps its anchor, so /faq/#payment still works.
 */
export function SearchableFaq({ groups }: { groups: readonly FaqGroup[] }) {
  const uid = useId();
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const counts = useMemo(() => countByTopic(groups, query), [groups, query]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const hits = useMemo(() => searchFaq(groups, query, topic), [groups, query, topic]);
  const tabs = [{ id: null, heading: "All", count: total }, ...groups.map((g) => ({ id: g.id, heading: g.heading, count: counts[g.id] ?? 0 }))];

  return (
    <div>
      <label htmlFor={`${uid}-q`} className="sr-only">
        Search the questions
      </label>
      <Input id={`${uid}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search the questions" className="h-12 max-w-xl rounded-full px-5" />
      <div role="group" aria-label="Topics" className="mt-4 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t.id ?? "all"} type="button" aria-pressed={topic === t.id} onClick={() => setTopic(t.id)} className={`focus-visible:ring-ring/50 inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-hidden ${topic === t.id ? "bg-foreground text-background border-foreground" : "bg-card hover:border-gold-text"}`}>
            {t.heading}
            <span className={`text-xs tabular-nums ${topic === t.id ? "opacity-80" : "text-muted-foreground"}`}>{t.count}</span>
          </button>
        ))}
      </div>
      <p role="status" className="text-muted-foreground mt-4 text-sm">
        {hits.length === 1 ? "1 question" : `${hits.length} questions`}
        {query.trim() ? ` match “${query.trim()}”` : ""}
      </p>
      <div className="divide-hairline mt-2 divide-y">
        {hits.map(({ group, item }) => (
          <div key={item.id} id={item.id} className="scroll-mt-6 py-5">
            <p className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">{group.heading}</p>
            <h3 className="mt-1 text-lg leading-snug">
              <Marked text={item.question} query={query} />
            </h3>
            {item.answer.map((text) => (
              <p key={text} className="mt-2 leading-7">
                <Marked text={text} query={query} />
              </p>
            ))}
            <div className="mt-1 flex flex-wrap items-center gap-x-5">
              {item.link &&
                (item.link.external ? (
                  <a href={item.link.to} rel="noopener" className="text-gold-text inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                    {item.link.label}
                  </a>
                ) : (
                  <Link to={item.link.to} className="text-gold-text inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                    {item.link.label}
                  </Link>
                ))}
              <CopyLink id={item.id} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
