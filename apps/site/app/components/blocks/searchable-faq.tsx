import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import type { FaqGroup } from "../../content/faq";
import { countByTopic, searchFaq, splitMatches } from "../../lib/faq-search";
import { usePrefersReducedMotion } from "../../lib/use-in-view";
import { Check, Close, LinkIcon, Plus, Search } from "../icons";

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

/** Copies a link to one question and says so for a moment. Falls back to setting the hash when the clipboard is blocked. */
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
    <button type="button" onClick={onClick} className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex min-h-11 items-center gap-1.5 rounded-md text-xs font-medium focus-visible:ring-[3px] focus-visible:outline-hidden">
      {copied ? <Check size={14} /> : <LinkIcon size={14} />}
      <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
      <span className="sr-only"> to this question</span>
    </button>
  );
}

export interface SearchableFaqProps {
  eyebrow?: string;
  title?: string;
  description?: string;
  groups: readonly FaqGroup[];
  /** A card under the topic list: "Still stuck?" with one button. */
  contact?: { title: string; text: string; label: string; href: string };
}

/**
 * Searchable FAQ (devl faq): a sticky left column with the eyebrow, title, a search box with a clear button and a
 * topic list whose counts follow the search; on the right, an accordion with one question open at a time, topic
 * headings, matches marked in the text and a copy-link button per question. Opens the question named in the URL hash.
 * Every question keeps its anchor id, so /faq/#payment still lands on it. On a phone the topics scroll sideways.
 */
export function SearchableFaq({ eyebrow = "FAQ", title = "Questions, answered", description, groups, contact }: SearchableFaqProps) {
  const uid = useId();
  const reduce = usePrefersReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const counts = useMemo(() => countByTopic(groups, query), [groups, query]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const hits = useMemo(() => searchFaq(groups, query, topic), [groups, query, topic]);
  const tabs = [{ id: null, heading: "All", count: total }, ...groups.map((g) => ({ id: g.id, heading: g.heading, count: counts[g.id] ?? 0 }))];

  // A link such as /faq/#payment (a question) or /faq/#buying (a topic) opens and scrolls to it.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const group = groups.find((g) => g.id === id);
    const item = groups.flatMap((g) => g.items).find((i) => i.id === id);
    if (group) setTopic(group.id);
    if (item) setOpen(item.id);
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }));
  }, [groups, reduce]);

  let lastGroup = "";
  let headings = 0;
  const rows: ReactNode[] = hits.map(({ group, item }) => {
    const isOpen = open === item.id;
    const showHeading = topic === null && lastGroup !== group.id;
    lastGroup = group.id;
    if (showHeading) headings++;
    return (
      <div key={item.id}>
        {showHeading && <p className={`text-muted-foreground border-hairline border-b pb-3 text-[0.6875rem] font-medium tracking-wider uppercase ${headings > 1 ? "pt-10" : ""}`}>{group.heading}</p>}
        <div id={item.id} className="border-hairline group/item scroll-mt-24 border-b">
          <div className="flex items-start gap-2">
            <h3 className="flex-1 text-[0.9375rem] leading-snug">
              <button type="button" aria-expanded={isOpen} aria-controls={`${uid}-${item.id}`} onClick={() => setOpen(isOpen ? null : item.id)} className="focus-visible:ring-ring/50 flex min-h-12 w-full items-start gap-4 rounded-md py-4 text-left font-medium focus-visible:ring-[3px] focus-visible:outline-hidden">
                <span className="flex-1 text-pretty">
                  <Marked text={item.question} query={query} />
                </span>
                <span aria-hidden="true" className={`bg-background text-muted-foreground flex size-6 shrink-0 items-center justify-center self-center rounded-full border transition-[rotate,background-color,color] duration-200 motion-reduce:transition-none ${isOpen ? "bg-primary text-primary-foreground border-primary rotate-45" : ""}`}>
                  <Plus size={14} />
                </span>
              </button>
            </h3>
          </div>
          <div id={`${uid}-${item.id}`} role="region" aria-label={item.question} className={`grid transition-[grid-template-rows,opacity] duration-[250ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={!isOpen}>
            <div className="overflow-hidden">
              <div className="pb-4">
                {item.answer.map((text) => (
                  <p key={text} className="text-muted-foreground mb-2 leading-7">
                    <Marked text={text} query={query} />
                  </p>
                ))}
                <div className="flex flex-wrap items-center gap-x-5">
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
            </div>
          </div>
        </div>
      </div>
    );
  });

  return (
    <section aria-labelledby={`${uid}-title`} className="mx-auto w-full max-w-[1312px]">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] lg:gap-16">
        <div className="min-w-0 lg:sticky lg:top-8 lg:self-start">
          {eyebrow && <p className="text-muted-foreground text-xs font-medium tracking-widest uppercase">{eyebrow}</p>}
          <h2 id={`${uid}-title`} className="mt-2 text-3xl text-balance sm:text-4xl">{title}</h2>
          {description && <p className="text-muted-foreground mt-3 text-sm leading-relaxed text-pretty">{description}</p>}
          <div className="relative mt-7">
            <label htmlFor={`${uid}-q`} className="sr-only">
              Search questions
            </label>
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <input id={`${uid}-q`} type="search" value={query} placeholder="Search questions" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQuery("")} className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/25 placeholder:text-muted-foreground/70 h-11 w-full rounded-lg border ps-9 pe-10 text-base shadow-xs outline-none focus-visible:ring-[3px] sm:text-sm [&::-webkit-search-cancel-button]:appearance-none" />
            {query && (
              <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/50 absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:outline-hidden">
                <Close size={14} />
              </button>
            )}
          </div>
          <div role="group" aria-label="Topics" className="-mx-4 mt-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:mt-5 lg:flex-col lg:overflow-visible lg:px-0">
            {tabs.map((t) => (
              <button key={t.id ?? "all"} type="button" aria-pressed={topic === t.id} onClick={() => setTopic(t.id)} className={`focus-visible:ring-ring/50 flex h-11 shrink-0 items-center justify-between gap-3 rounded-full px-4 text-sm focus-visible:ring-2 focus-visible:outline-hidden lg:rounded-lg ${topic === t.id ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"} ${t.count === 0 && topic !== t.id ? "opacity-50" : ""}`}>
                <span className="font-medium">{t.heading}</span>
                <span className="text-muted-foreground font-mono text-xs tabular-nums">{t.count}</span>
              </button>
            ))}
          </div>
          {contact && (
            <div className="bg-card border-hairline mt-8 hidden rounded-2xl border p-5 shadow-xs lg:block">
              <p className="text-sm font-medium">{contact.title}</p>
              <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{contact.text}</p>
              <Button asChild variant="outline" size="sm" className="mt-4 h-10">
                <a href={contact.href}>{contact.label}</a>
              </Button>
            </div>
          )}
        </div>
        <div className="min-w-0" ref={listRef}>
          <p role="status" className="text-muted-foreground mb-3 text-sm">
            {hits.length === 1 ? "1 question" : `${hits.length} questions`}
            {query.trim() ? ` match “${query.trim()}”` : ""}
          </p>
          <div className={topic !== null ? "border-hairline border-t" : ""}>{rows}</div>
        </div>
      </div>
    </section>
  );
}
