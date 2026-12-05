import { Link } from "react-router";

import { PageBody, PageFrame } from "../../components/page-parts";
import { ReadingHeader } from "../../components/reading-header";
import { formatPostDate, groupByMonth, NEWS_ACTION, NEWS_INDEX, NEWS_SUMMARIES, type NewsSummary } from "../../content/news";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: NEWS_INDEX.seo.title, description: NEWS_INDEX.seo.description, path: NEWS_INDEX.path });

const [FEATURED, ...REST] = NEWS_SUMMARIES;
const GROUPS = groupByMonth(REST);

/** A card (devl article-cards pattern): cover, date, title and excerpt; the whole card is the link. */
function Card({ post, feature = false }: { post: NewsSummary; feature?: boolean }) {
  return (
    <article className={`bg-card hover:border-gold-text focus-within:ring-ring/50 group relative flex h-full flex-col overflow-hidden ${feature ? "lg:grid lg:grid-cols-[1.3fr_1fr]" : ""} rounded-2xl border transition-[border-color,box-shadow,transform] duration-200 focus-within:ring-[3px] motion-safe:hover:-translate-y-0.5 hover:shadow-sm`}>
      {post.hero ? (
        <div className={`bg-muted overflow-hidden ${feature ? "aspect-[16/9] lg:aspect-auto lg:h-full lg:min-h-80" : "aspect-[16/9]"}`}>
          <img src={post.hero.src} alt="" width={post.hero.width} height={post.hero.height} loading={feature ? "eager" : "lazy"} decoding="async" className="size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]" />
        </div>
      ) : (
        <div aria-hidden className="bg-gold-soft aspect-[16/9]" />
      )}
      <div className={`flex flex-1 flex-col ${feature ? "p-6 sm:p-8 lg:justify-center" : "p-5"}`}>
        <p className="text-gold-text text-xs font-semibold tracking-widest uppercase">
          {feature ? "Latest · " : ""}
          <time dateTime={post.date.slice(0, 10)}>{formatPostDate(post.date)}</time>
        </p>
        {feature ? (
          <h2 className="font-heading mt-3 text-2xl leading-tight sm:text-3xl">
            <Link to={post.path} className="after:absolute after:inset-0 focus-visible:outline-none">
              {post.title}
            </Link>
          </h2>
        ) : (
          <h3 className="mt-2 text-lg leading-snug">
            <Link to={post.path} className="after:absolute after:inset-0 focus-visible:outline-none">
              {post.title}
            </Link>
          </h3>
        )}
        <p className={`text-muted-foreground mt-3 text-sm leading-6 ${feature ? "line-clamp-4 sm:text-base sm:leading-7" : "line-clamp-2"}`}>{post.excerpt}</p>
        <p className="text-gold-text mt-4 text-sm font-medium" aria-hidden>
          Read the post →
        </p>
      </div>
    </article>
  );
}

export default function NewsIndex() {
  return (
    <PageFrame>
      <ReadingHeader eyebrow="Journal" h1={NEWS_INDEX.h1} intro={NEWS_INDEX.intro} action={NEWS_ACTION} />
      <PageBody>
        {FEATURED && (
          <section aria-label="Latest post" className="mb-12">
            <Card post={FEATURED} feature />
          </section>
        )}
        <nav aria-label="Jump to a month" className="mb-10">
          <ul className="flex flex-wrap gap-2">
            {GROUPS.map((g) => (
              <li key={g.key}>
                <a href={`#m-${g.key}`} className="bg-card hover:border-gold-text focus-visible:ring-ring/50 inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-hidden">
                  {g.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-col gap-14">
          {GROUPS.map((g) => (
            <section key={g.key} id={`m-${g.key}`} aria-labelledby={`h-${g.key}`} className="scroll-mt-24">
              <h2 id={`h-${g.key}`} className="border-hairline border-b pb-3 text-2xl sm:text-3xl">
                {g.label}
              </h2>
              <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {g.posts.map((p) => (
                  <li key={p.slug}>
                    <Card post={p} />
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
