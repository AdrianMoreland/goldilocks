import { Link } from "react-router";

import type { FaqContent } from "../content/faq";
import { PageBody, PageFrame, PageHero } from "./page-parts";

/** The FAQ: a row of topic links, then each topic with its questions. Every topic and every question has an anchor. */
export function FaqPage({ page }: { page: FaqContent }) {
  return (
    <PageFrame>
      <PageHero h1={page.h1} intro={page.intro} action={page.primaryAction} />
      <PageBody>
        <nav aria-label="Topics" className="max-w-3xl">
          <ul className="flex flex-wrap gap-2">
            {page.groups.map((g) => (
              <li key={g.id}>
                <a href={`#${g.id}`} className="hover:border-gold-text bg-card inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium">
                  {g.heading}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-10 flex max-w-3xl flex-col gap-12">
          {page.groups.map((g) => (
            <section key={g.id} id={g.id} className="scroll-mt-6">
              <h2 className="text-2xl sm:text-3xl">{g.heading}</h2>
              <div className="mt-2 divide-y">
                {g.items.map((item) => (
                  <div key={item.id} id={item.id} className="scroll-mt-6 py-5">
                    <h3 className="text-lg leading-snug">{item.question}</h3>
                    {item.answer.map((text) => (
                      <p key={text} className="mt-2 leading-7">
                        {text}
                      </p>
                    ))}
                    {item.link && (
                      <p className="mt-2">
                        {item.link.external ? (
                          <a href={item.link.to} rel="noopener" className="text-gold-text font-medium underline underline-offset-4">
                            {item.link.label}
                          </a>
                        ) : (
                          <Link to={item.link.to} className="text-gold-text font-medium underline underline-offset-4">
                            {item.link.label}
                          </Link>
                        )}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </PageBody>
    </PageFrame>
  );
}
