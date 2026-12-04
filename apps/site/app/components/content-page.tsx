import type { ContentPageContent } from "../content/types";
import { PageBody, PageFrame, PageHero } from "./page-parts";

/**
 * A text page: h1, intro, sections, one primary action and an optional aside. Props only, no data fetching.
 * `children` render after the sections, for a page that needs something extra (a table, a form link).
 */
export function ContentPage({ page, children }: { page: ContentPageContent; children?: React.ReactNode }) {
  return (
    <PageFrame>
      <PageHero h1={page.h1} intro={page.intro} action={page.primaryAction} />
      <PageBody className={page.aside ? "grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]" : ""}>
        <div className="flex max-w-3xl flex-col gap-10">
          {page.sections.map((section) => (
            <section key={section.heading} id={section.id} className="scroll-mt-6">
              <h2 className="text-2xl leading-snug sm:text-3xl">{section.heading}</h2>
              {section.paragraphs?.map((text) => (
                <p key={text} className="mt-4 text-base leading-7">
                  {text}
                </p>
              ))}
              {section.items && (
                <ul className="mt-4 list-disc space-y-2 pl-6 leading-7">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          {children}
        </div>
        {page.aside && (
          <aside aria-label={page.aside.heading} className="bg-card h-fit rounded-lg border p-5 lg:sticky lg:top-6">
            <h2 className="text-xl">{page.aside.heading}</h2>
            {page.aside.lines.map((line) => (
              <p key={line} className="text-muted-foreground mt-2 text-sm leading-6">
                {line}
              </p>
            ))}
          </aside>
        )}
      </PageBody>
    </PageFrame>
  );
}
