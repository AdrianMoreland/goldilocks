import { COMPANY } from "../config/company";
import type { LegalBlock, LegalPageContent } from "../content/legal-types";
import { PageBody, PageFrame, PageHero } from "./page-parts";

function Block({ block }: { block: LegalBlock }) {
  switch (block.kind) {
    case "p":
      return <p className="mt-4 text-base leading-7">{block.text}</p>;
    case "label":
      return <h3 className="mt-6 text-lg">{block.text}</h3>;
    case "ul":
      return (
        <ul className="mt-4 list-disc space-y-2 pl-6 leading-7">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case "lines":
      return (
        <p className="mt-4 text-base leading-7">
          {block.lines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </p>
      );
  }
}

/**
 * A legal page: the page header (company name and number from COMPANY, and the last updated date), a table of
 * contents and the legal text. The text is shown as it is on the live site; only headings and anchors are added.
 */
export function LegalPage({ page }: { page: LegalPageContent }) {
  const opening = page.sections.filter((s) => s.heading === null && s.blocks.length > 0);
  const titled = page.sections.filter((s) => s.heading !== null);
  return (
    <PageFrame>
      <PageHero h1={page.h1} intro={page.intro} action={page.primaryAction} />
      <PageBody>
        <div className="max-w-3xl">
          <dl className="bg-card grid gap-x-6 gap-y-1 rounded-lg border p-5 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-muted-foreground">Company</dt>
            <dd className="font-medium">{COMPANY.legalName}</dd>
            <dt className="text-muted-foreground">Company number</dt>
            <dd className="font-medium tabular-nums">{COMPANY.companyNumber}</dd>
            <dt className="text-muted-foreground">Last updated</dt>
            <dd className="font-medium">
              <time dateTime={page.updated.iso}>{page.updated.label}</time>
            </dd>
          </dl>

          <nav aria-labelledby="toc-heading" className="mt-8">
            <h2 id="toc-heading" className="text-xl">
              On this page
            </h2>
            <ol className="mt-3 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
              {titled.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-gold-text inline-block py-1 font-medium underline underline-offset-4">
                    {s.number ? `${s.number}. ` : ""}
                    {s.heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {opening.map((s) => (
            <section key={s.id} className="mt-10">
              {s.blocks.map((b, i) => (
                <Block key={i} block={b} />
              ))}
            </section>
          ))}
          {titled.map((s) => (
            <section key={s.id} id={s.id} className="mt-10 scroll-mt-6">
              <h2 className="text-2xl leading-snug">
                {s.number ? `${s.number}. ` : ""}
                {s.heading}
              </h2>
              {s.blocks.map((b, i) => (
                <Block key={i} block={b} />
              ))}
            </section>
          ))}
        </div>
      </PageBody>
    </PageFrame>
  );
}
