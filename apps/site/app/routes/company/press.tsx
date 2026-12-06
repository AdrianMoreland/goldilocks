import { InfoPage } from "../../components/info-page";
import { PRESS, PRESS_PAGE, pressLinkLabel } from "../../content/press";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: PRESS_PAGE.seo.title, description: PRESS_PAGE.seo.description, path: PRESS_PAGE.path });

export default function Press() {
  return (
    <InfoPage page={PRESS_PAGE} eyebrow="Press">
      <section id="coverage" aria-labelledby="coverage-heading" className="border-hairline scroll-mt-6 border-t py-8">
        <h2 id="coverage-heading" className="text-2xl leading-snug sm:text-3xl">
          Coverage
        </h2>
        <p className="text-muted-foreground mt-3 text-sm">Each link opens the article on the publisher’s own site.</p>
        <ul className="divide-hairline mt-4 divide-y">
          {PRESS.map((entry) => (
            <li key={entry.publisher} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-6">
              <span className="font-heading text-lg sm:w-56 sm:shrink-0">{entry.publisher}</span>
              <span className="flex flex-wrap gap-x-5 gap-y-1">
                {entry.links.map((link, i) => (
                  <a key={link.href} href={link.href} rel="noopener" className="text-gold-text inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                    {pressLinkLabel(entry, i)}
                    <span className="sr-only"> ({entry.publisher})</span>
                  </a>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </InfoPage>
  );
}
