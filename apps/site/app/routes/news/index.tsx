import { Link } from "react-router";

import { PageBody, PageFrame, PageHero } from "../../components/page-parts";
import { groupByMonth, formatPostDate, NEWS_ACTION, NEWS_INDEX, NEWS_SUMMARIES } from "../../content/news";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: NEWS_INDEX.seo.title, description: NEWS_INDEX.seo.description, path: NEWS_INDEX.path });

const GROUPS = groupByMonth(NEWS_SUMMARIES);

export default function NewsIndex() {
  return (
    <PageFrame>
      <PageHero h1={NEWS_INDEX.h1} intro={NEWS_INDEX.intro} action={NEWS_ACTION} />
      <PageBody>
        <nav aria-label="Jump to a month" className="mb-10">
          <ul className="flex flex-wrap gap-2">
            {GROUPS.map((g) => (
              <li key={g.key}>
                <a href={`#m-${g.key}`} className="hover:border-gold-text focus-visible:ring-ring inline-block rounded-full border px-3 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none">
                  {g.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-col gap-12">
          {GROUPS.map((g) => (
            <section key={g.key} id={`m-${g.key}`} aria-labelledby={`h-${g.key}`} className="scroll-mt-24">
              <h2 id={`h-${g.key}`} className="text-2xl sm:text-3xl">
                {g.label}
              </h2>
              <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {g.posts.map((p) => (
                  <li key={p.slug} className="bg-card hover:border-gold-text focus-within:border-gold-text focus-within:ring-ring relative flex flex-col overflow-hidden rounded-lg border transition-colors focus-within:ring-2">
                    {p.hero ? (
                      <img src={p.hero.src} alt="" width={p.hero.width} height={p.hero.height} loading="lazy" decoding="async" className="bg-muted aspect-[16/9] w-full object-cover" />
                    ) : null}
                    <div className="flex flex-1 flex-col p-5">
                      <p className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">
                        <time dateTime={p.date.slice(0, 10)}>{formatPostDate(p.date)}</time>
                      </p>
                      <h3 className="mt-2 text-lg leading-snug">
                        <Link to={p.path} className="after:absolute after:inset-0 focus-visible:outline-none">
                          {p.title}
                        </Link>
                      </h3>
                      <p className="text-muted-foreground mt-2 line-clamp-2 text-sm leading-6">{p.excerpt}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </PageBody>
    </PageFrame>
  );
}
