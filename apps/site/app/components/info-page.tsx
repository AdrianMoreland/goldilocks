import { Link } from "react-router";

import type { ContentPageContent, ContentSection, PageAction } from "../content/types";
import { HowItWorks } from "./blocks/how-it-works";
import { StatsBand, type Stat } from "./blocks/stats-band";
import { PageFrame } from "./page-parts";

const pill = "bg-inverse text-inverse-foreground focus-visible:ring-ring/50 inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:outline-hidden";

const arrow = (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** The pill button for a page's primary action: a link in this site, or outside it. */
export function ActionPill({ action }: { action: PageAction }) {
  const external = action.external || action.to.startsWith("#");
  return external ? (
    <a href={action.to} rel={action.external && !action.to.startsWith("tel:") ? "noopener" : undefined} className={pill}>
      {action.label}
      {arrow}
    </a>
  ) : (
    <Link to={action.to} className={pill}>
      {action.label}
      {arrow}
    </Link>
  );
}

/**
 * The head of an information page (reui contact-4 pattern): a small eyebrow, the one h1, a muted lede and the primary
 * action as a dark pill, over a hairline. A soft gold glow sits behind it.
 */
export function InfoHero({ eyebrow, h1, intro, action, children }: { eyebrow?: string; h1: string; intro: string; action: PageAction; children?: React.ReactNode }) {
  return (
    <section className="border-hairline relative overflow-hidden border-b px-4 pt-12 pb-10 sm:px-6 sm:pt-16 sm:pb-12 lg:px-8 xl:px-20">
      <div aria-hidden="true" className="bg-gold-soft absolute -top-40 left-1/3 -z-10 h-72 w-[40rem] max-w-[140vw] -translate-x-1/2 rounded-full opacity-60 blur-3xl" />
      <div className="mx-auto max-w-[1312px]">
        {eyebrow && <p className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">{eyebrow}</p>}
        <h1 className="mt-3 max-w-3xl text-4xl leading-[1.08] sm:text-5xl">{h1}</h1>
        <p className="text-muted-foreground mt-4 max-w-2xl text-base leading-7 sm:text-lg">{intro}</p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <ActionPill action={action} />
          {children}
        </div>
      </div>
    </section>
  );
}

function Section({ section }: { section: ContentSection }) {
  return (
    <section id={section.id} className="border-hairline scroll-mt-6 border-t py-8 first:border-t-0 md:grid md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10">
      <h2 className="text-2xl leading-snug">{section.heading}</h2>
      <div className="mt-3 max-w-2xl md:mt-0">
        {section.paragraphs?.map((text, i) => (
          <p key={text} className={`${i > 0 ? "mt-4" : ""} leading-7`}>
            {text}
          </p>
        ))}
        {section.items && (
          <ul className={`${section.paragraphs ? "mt-4" : ""} space-y-2 leading-7`}>
            {section.items.map((item) => (
              <li key={item} className="flex gap-3">
                <span aria-hidden="true" className="bg-gold mt-2.5 size-1.5 shrink-0 rounded-full" />
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/**
 * A text page on the new look: hero, then each section as a heading beside its text on a hairline row, an optional
 * "steps" section drawn with the how-it-works block, an optional stats band, and the aside as a panel card.
 */
export function InfoPage({ page, eyebrow, stepsSectionId, stepsHeading, stats, statsLabel, children }: { page: ContentPageContent; eyebrow?: string; stepsSectionId?: string; stepsHeading?: string; stats?: readonly Stat[]; statsLabel?: string; children?: React.ReactNode }) {
  const stepsSection = stepsSectionId ? page.sections.find((s) => s.id === stepsSectionId) : undefined;
  const sections = page.sections.filter((s) => s !== stepsSection);
  return (
    <PageFrame>
      <InfoHero eyebrow={eyebrow} h1={page.h1} intro={page.intro} action={page.primaryAction} />
      {stats && <StatsBand label={statsLabel ?? "In figures"} stats={stats} />}
      {stepsSection?.items && <HowItWorks heading={stepsHeading ?? stepsSection.heading} steps={stepsSection.items.map((title) => ({ title, text: "" }))} />}
      <div className={`mx-auto max-w-[1312px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8 xl:px-20 ${page.aside ? "grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]" : ""}`}>
        <div>
          {sections.map((s) => (
            <Section key={s.heading} section={s} />
          ))}
          {children}
        </div>
        {page.aside && (
          <aside aria-label={page.aside.heading} className="bg-panel border-hairline h-fit rounded-2xl border p-6 lg:sticky lg:top-6">
            <h2 className="text-xl">{page.aside.heading}</h2>
            {page.aside.lines.map((line) => (
              <p key={line} className="text-muted-foreground mt-2 text-sm leading-6">
                {line}
              </p>
            ))}
          </aside>
        )}
      </div>
    </PageFrame>
  );
}
