import { COMPANY } from "../config/company";
import type { LegalBlock, LegalPageContent } from "../content/legal-types";
import { PageBody, PageFrame } from "./page-parts";
import { ReadingHeader } from "./reading-header";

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
  const toc = (
    <nav aria-labelledby="toc-heading">
      <h2 id="toc-heading" className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">
        On this page
      </h2>
      <ol className="mt-3 flex flex-col text-sm">
        {titled.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} className="hover:text-gold-text focus-visible:ring-ring/50 flex min-h-11 items-center rounded-md py-1 leading-snug font-medium focus-visible:ring-[3px] focus-visible:outline-hidden">
              {s.number ? `${s.number}. ` : ""}
              {s.heading}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
  return (
    <PageFrame>
      <ReadingHeader eyebrow="Legal" h1={page.h1} intro={page.intro} action={page.primaryAction} />
      <PageBody>
        {/* The section list sits beside the text from 900px and stays in view; on a phone it comes first. */}
        <div className="grid gap-10 min-[900px]:grid-cols-[240px_minmax(0,1fr)] min-[900px]:gap-14">
          <aside className="min-[900px]:sticky min-[900px]:top-6 min-[900px]:max-h-[calc(100vh-3rem)] min-[900px]:self-start min-[900px]:overflow-y-auto">
            <dl className="bg-panel grid gap-x-6 gap-y-1 rounded-xl p-5 text-sm">
              <dt className="text-muted-foreground">Company</dt>
              <dd className="font-medium">{COMPANY.legalName}</dd>
              <dt className="text-muted-foreground mt-2">Company number</dt>
              <dd className="font-medium tabular-nums">{COMPANY.companyNumber}</dd>
              <dt className="text-muted-foreground mt-2">Last updated</dt>
              <dd className="font-medium">
                <time dateTime={page.updated.iso}>{page.updated.label}</time>
              </dd>
            </dl>
            <div className="mt-8">{toc}</div>
          </aside>
          <div className="max-w-3xl">
            {opening.map((s) => (
              <section key={s.id} className="mb-10">
                {s.blocks.map((b, i) => (
                  <Block key={i} block={b} />
                ))}
              </section>
            ))}
            {titled.map((s) => (
              <section key={s.id} id={s.id} className="border-hairline scroll-mt-6 border-t py-8 first:border-t-0">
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
        </div>
      </PageBody>
    </PageFrame>
  );
}
