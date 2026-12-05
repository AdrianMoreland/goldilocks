import type { FaqContent } from "../content/faq";
import { SearchableFaq } from "./blocks/searchable-faq";
import { ReadingHeader } from "./reading-header";
import { PageBody, PageFrame } from "./page-parts";

/**
 * The FAQ: the searchable block with every topic and question. Each question keeps its anchor, and a topic id
 * (such as /faq/#buying) lands on the list.
 */
export function FaqPage({ page }: { page: FaqContent }) {
  return (
    <PageFrame>
      <ReadingHeader eyebrow="Help" h1={page.h1} intro={page.intro} action={page.primaryAction} />
      <PageBody>
        <div className="max-w-3xl">
          {page.groups.map((g) => (
            <span key={g.id} id={g.id} className="block scroll-mt-6" />
          ))}
          <SearchableFaq groups={page.groups} />
        </div>
      </PageBody>
    </PageFrame>
  );
}
